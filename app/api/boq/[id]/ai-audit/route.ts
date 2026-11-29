import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { enqueueOutboxEvent, dispatchOutboxById } from '@/lib/webhook';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession([
    'ESTIMATOR',
    'HR_ADMIN',
    'DIRECTOR',
    'ENG_CIVIL',
    'ENG_MECHANICAL',
    'ENG_ELECTRICAL',
  ]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const boq = await prisma.boqHeader.findUnique({
    where: { id },
    include: {
      region: true,
      project: { select: { id: true, code: true, name: true } },
      items: { include: { catalog: true } },
    },
  });

  if (!boq) {
    return NextResponse.json({ error: 'BoQ not found' }, { status: 404 });
  }

  const idempotencyKey = `boq-audit-${boq.id}-${randomUUID()}`;
  const payload = {
    boqId: boq.id,
    projectId: boq.projectId,
    projectCode: boq.project.code,
    title: boq.title,
    regionCode: boq.region.code,
    subtotalDirect: Number(boq.subtotalDirect),
    mobilizationTotal: Number(boq.mobilizationTotal),
    grandTotal: Number(boq.grandTotal),
    items: boq.items.map((it) => ({
      id: it.id,
      name: it.itemName,
      unit: it.unit,
      quantity: Number(it.quantity),
      materialUnitRate: Number(it.materialUnitRate),
      laborUnitRate: Number(it.laborUnitRate),
      unitRateApplied: Number(it.unitRateApplied),
      totalCost: Number(it.totalCost),
      isManuallyEdited: it.isManuallyEdited,
    })),
    requestedBy: auth.session.fullName,
  };

  const outbox = await prisma.$transaction(async (tx) => {
    const created = await enqueueOutboxEvent(tx, {
      eventType: 'boq.audit_requested',
      projectId: boq.projectId,
      aggregateType: 'BoqHeader',
      aggregateId: boq.id,
      idempotencyKey,
      payload,
    });

    await tx.auditLog.create({
      data: {
        projectId: boq.projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'BOQ_AI_AUDIT_REQUESTED',
        entityType: 'BoqHeader',
        entityId: boq.id,
        metadata: { outboxId: created.id, idempotencyKey },
      },
    });

    return created;
  });

  const dispatchResult = await dispatchOutboxById(outbox.id);

  return NextResponse.json({
    outboxId: outbox.id,
    idempotencyKey,
    dispatchStatus: dispatchResult.status,
    dispatchError: dispatchResult.error ?? null,
  });
}
