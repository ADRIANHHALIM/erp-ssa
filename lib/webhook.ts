import { createHmac, timingSafeEqual } from 'crypto';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { simulateN8nWorkflow } from './localAutomationSimulator';
import { processVerifiedCallback } from './n8nCallbackProcessor';

const REPLAY_WINDOW_SECONDS = 300; // 5 minutes

const EVENT_SLUG_MAP: Record<string, string> = {
  'boq.approved': 'boq-approved',
  'boq.audit_requested': 'boq-audit',
  'procurement.po_issued': 'procurement-po-issued',
  'hr.leave_submitted': 'hr-leave-submitted',
  'hr.payroll_dispatched': 'hr-payroll-dispatched',
};

function getWebhookSecret(): string {
  const secret = process.env.WEBHOOK_HMAC_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('WEBHOOK_HMAC_SECRET must be set in production.');
    }
    return 'pt-ssa-local-dev-webhook-hmac-secret';
  }
  return secret;
}

export function signWebhookPayload(timestamp: string, rawBody: string, secret: string): string {
  const hex = createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');
  return `sha256=${hex}`;
}

export function verifyWebhookSignature(
  timestamp: string | null,
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): { valid: boolean; reason?: string } {
  if (!timestamp || !signatureHeader) {
    return { valid: false, reason: 'Missing X-SSA-Timestamp or X-SSA-Signature header' };
  }

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) {
    return { valid: false, reason: 'Invalid timestamp format' };
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - tsNum) > REPLAY_WINDOW_SECONDS) {
    return { valid: false, reason: 'Timestamp outside 5-minute replay window' };
  }

  const expected = signWebhookPayload(timestamp, rawBody, secret);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(signatureHeader, 'utf8');

  if (expectedBuf.length !== receivedBuf.length) {
    return { valid: false, reason: 'Signature length mismatch' };
  }

  if (!timingSafeEqual(expectedBuf, receivedBuf)) {
    return { valid: false, reason: 'Invalid HMAC signature' };
  }

  return { valid: true };
}

export interface EnqueueOutboxInput {
  eventType: string;
  projectId?: string | null;
  aggregateType: string;
  aggregateId: string;
  idempotencyKey: string;
  payload: Prisma.InputJsonValue;
}

export async function enqueueOutboxEvent(
  tx: Prisma.TransactionClient,
  input: EnqueueOutboxInput
) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const rawBody = JSON.stringify(input.payload);
  const signature = signWebhookPayload(timestamp, rawBody, getWebhookSecret());

  return tx.webhookOutbox.create({
    data: {
      eventType: input.eventType,
      projectId: input.projectId ?? null,
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
      idempotencyKey: input.idempotencyKey,
      payload: input.payload,
      signature,
      status: 'PENDING',
    },
  });
}

export async function dispatchOutboxById(outboxId: string): Promise<{
  id: string;
  status: 'DISPATCHED' | 'FAILED';
  error?: string;
}> {
  const row = await prisma.webhookOutbox.findUnique({ where: { id: outboxId } });
  if (!row) {
    return { id: outboxId, status: 'FAILED', error: 'Outbox row not found' };
  }

  const secret = getWebhookSecret();
  const mode = process.env.AUTOMATION_MODE === 'n8n' ? 'n8n' : 'local_simulator';

  if (mode === 'local_simulator') {
    try {
      const simulated = simulateN8nWorkflow(row);
      const timestamp = String(Math.floor(Date.now() / 1000));

      if (simulated) {
        const rawCb = JSON.stringify(simulated);
        const cbSig = signWebhookPayload(timestamp, rawCb, secret);
        const check = verifyWebhookSignature(timestamp, rawCb, cbSig, secret);
        if (!check.valid) {
          throw new Error(check.reason || 'HMAC self-verification failed');
        }
        await processVerifiedCallback(simulated);
      }

      await prisma.webhookOutbox.update({
        where: { id: row.id },
        data: {
          status: 'DISPATCHED',
          attempts: { increment: 1 },
          lastError: null,
        },
      });
      return { id: row.id, status: 'DISPATCHED' };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Simulator error';
      await prisma.webhookOutbox.update({
        where: { id: row.id },
        data: {
          status: 'FAILED',
          attempts: { increment: 1 },
          lastError: message.slice(0, 300),
        },
      });
      return { id: row.id, status: 'FAILED', error: message };
    }
  }

  const baseUrl = (process.env.N8N_WEBHOOK_BASE_URL || 'http://n8n:5678/webhook').replace(/\/$/, '');
  const slug = EVENT_SLUG_MAP[row.eventType] ?? row.eventType.replace(/\./g, '-');
  const targetUrl = `${baseUrl}/${slug}`;

  const timestamp = String(Math.floor(Date.now() / 1000));
  const rawBody = JSON.stringify(row.payload);
  const signature = signWebhookPayload(timestamp, rawBody, secret);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-SSA-Signature': signature,
        'X-SSA-Timestamp': timestamp,
        'X-Idempotency-Key': row.idempotencyKey,
      },
      body: rawBody,
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      await prisma.webhookOutbox.update({
        where: { id: row.id },
        data: {
          status: 'FAILED',
          attempts: { increment: 1 },
          signature,
          lastError: `HTTP ${res.status}: ${errText.slice(0, 300)}`,
        },
      });
      return { id: row.id, status: 'FAILED', error: `HTTP ${res.status}` };
    }

    await prisma.webhookOutbox.update({
      where: { id: row.id },
      data: {
        status: 'DISPATCHED',
        attempts: { increment: 1 },
        signature,
        lastError: null,
      },
    });
    return { id: row.id, status: 'DISPATCHED' };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Network error';
    await prisma.webhookOutbox.update({
      where: { id: row.id },
      data: {
        status: 'FAILED',
        attempts: { increment: 1 },
        signature,
        lastError: message.slice(0, 300),
      },
    });
    return { id: row.id, status: 'FAILED', error: message };
  }
}
