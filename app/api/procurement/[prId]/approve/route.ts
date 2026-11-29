import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { dispatchOutboxById, enqueueOutboxEvent } from '@/lib/webhook';

const approvePoSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  notes: z.string().max(500).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ prId: string }> }
) {
  const auth = await requireApiSession(['DIRECTOR', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const { prId } = await context.params;
  const body = await request.json();
  const parsed = approvePoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Decision (APPROVE | REJECT) is required' },
      { status: 400 }
    );
  }

  const pr = await prisma.purchaseRequest.findUnique({
    where: { id: prId },
    include: {
      project: { select: { id: true, code: true, name: true } },
      vendorQuotes: {
        where: { isSelected: true },
        include: { supplier: true },
      },
    },
  });

  if (!pr) {
    return NextResponse.json({ error: 'Purchase Request not found' }, { status: 404 });
  }

  if (pr.status !== 'PENDING_APPROVAL') {
    return NextResponse.json(
      { error: 'Only PENDING_APPROVAL Purchase Requests can be approved or rejected.' },
      { status: 409 }
    );
  }

  if (pr.requestedById && pr.requestedById === auth.session.sub) {
    return NextResponse.json(
      { error: 'Segregation of Duties: Submitter cannot approve their own Purchase Order.' },
      { status: 403 }
    );
  }

  const selectedQuote = pr.vendorQuotes[0] ?? null;
  const awardedAmount = selectedQuote ? Number(selectedQuote.quotedAmount) : Number(pr.totalEstimate);
  const effectiveTier =
    pr.approvalTier ?? (awardedAmount >= 500_000_000 ? 'EXECUTIVE_OVER_500M' : 'STANDARD_UNDER_500M');

  if (effectiveTier === 'EXECUTIVE_OVER_500M' && auth.session.role !== 'DIRECTOR') {
    return NextResponse.json(
      {
        error:
          'DOA Policy Forbidden: Purchase Orders >= Rp 500 Juta (EXECUTIVE_OVER_500M) require Project Director (DIRECTOR) approval.',
      },
      { status: 403 }
    );
  }

  const isApprove = parsed.data.decision === 'APPROVE';
  const notes = parsed.data.notes?.trim() || null;
  const idempotencyKey = `po-issued-${pr.id}-${randomUUID()}`;

  const outboxPayload = {
    prId: pr.id,
    prNumber: pr.prNumber,
    projectId: pr.projectId,
    projectCode: pr.project.code,
    supplierId: selectedQuote?.supplierId ?? null,
    supplierName: selectedQuote?.supplier.name ?? 'Selected Vendor',
    awardedAmount,
    budgetEstimate: Number(pr.totalEstimate),
    leadTimeDays: selectedQuote?.leadTimeDays ?? null,
    approvalTier: effectiveTier,
    approvedBy: auth.session.fullName,
    approvedByRole: auth.session.role,
  };

  const { updatedPr, outboxId } = await prisma.$transaction(async (tx) => {
    const updated = await tx.purchaseRequest.update({
      where: { id: pr.id },
      data: {
        status: isApprove ? 'PO_ISSUED' : 'REJECTED',
        approvedById: auth.session.sub,
        approvalNotes: notes,
        approvedAt: new Date(),
      },
    });

    await tx.notification.create({
      data: {
        projectId: pr.projectId,
        targetRole: 'PROCUREMENT',
        senderId: auth.session.sub,
        type: 'PO_DECISION',
        title: isApprove ? `PO Disetujui: ${pr.prNumber}` : `PO Ditolak: ${pr.prNumber}`,
        message: isApprove
          ? `PO untuk ${selectedQuote?.supplier.name ?? pr.prNumber} senilai Rp ${Math.round(awardedAmount).toLocaleString('id-ID')} resmi diterbitkan (${auth.session.fullName}).`
          : `Pengajuan PO ${pr.prNumber} ditolak oleh ${auth.session.fullName}: ${notes ?? 'Evaluasi ulang penawaran vendor.'}`,
        actionUrl: '/dashboard/procurement',
      },
    });

    await tx.auditLog.create({
      data: {
        projectId: pr.projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: isApprove ? 'PO_APPROVED_AND_ISSUED' : 'PO_REJECTED',
        entityType: 'PurchaseRequest',
        entityId: pr.id,
        metadata: {
          ...outboxPayload,
          notes,
        },
      },
    });

    let createdOutboxId: string | null = null;
    if (isApprove) {
      const outbox = await enqueueOutboxEvent(tx, {
        eventType: 'procurement.po_issued',
        projectId: pr.projectId,
        aggregateType: 'PurchaseRequest',
        aggregateId: pr.id,
        idempotencyKey,
        payload: outboxPayload,
      });
      createdOutboxId = outbox.id;
    }

    return { updatedPr: updated, outboxId: createdOutboxId };
  });

  if (outboxId) {
    await dispatchOutboxById(outboxId).catch(() => {});
  }

  return NextResponse.json({
    purchaseRequest: {
      ...updatedPr,
      totalEstimate: Number(updatedPr.totalEstimate),
    },
    outboxId,
  });
}
