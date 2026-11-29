import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { BOQ_REVIEWER_ROLES, requireApiSession } from '@/lib/auth';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(BOQ_REVIEWER_ROLES);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const boq = await prisma.boqHeader.findUnique({
    where: { id },
    include: {
      region: true,
      project: { select: { code: true, name: true } },
      sections: true,
      items: true,
    },
  });

  if (!boq) {
    return NextResponse.json({ error: 'BoQ not found' }, { status: 404 });
  }

  if (boq.status === 'APPROVED' || boq.status === 'CONVERTED_TO_PR') {
    return NextResponse.json({ error: 'BoQ is already approved.' }, { status: 409 });
  }

  if (boq.sections.length > 0 && boq.sections.some((s) => s.status !== 'APPROVED')) {
    return NextResponse.json(
      {
        error:
          'All 4 BoQ division sections must be APPROVED before finalizing Master BoQ approval.',
      },
      { status: 409 }
    );
  }

  const idempotencyKey = `boq-approved-${boq.id}-v${boq.version}-${randomUUID()}`;
  const outboxPayload = {
    boqId: boq.id,
    projectId: boq.projectId,
    projectCode: boq.project.code,
    projectName: boq.project.name,
    title: boq.title,
    regionCode: boq.region.code,
    subtotalDirect: Number(boq.subtotalDirect),
    mobilizationTotal: Number(boq.mobilizationTotal),
    grandTotal: Number(boq.grandTotal),
    itemCount: boq.items.length,
    approvedBy: auth.session.fullName,
  };

  const approved = await prisma.$transaction(async (tx) => {
    const updated = await tx.boqHeader.update({
      where: { id: boq.id },
      data: {
        status: 'APPROVED',
        approvedById: auth.session.sub,
      },
    });

    await tx.auditLog.create({
      data: {
        projectId: boq.projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'BOQ_APPROVED',
        entityType: 'BoqHeader',
        entityId: boq.id,
        metadata: outboxPayload,
      },
    });

    await tx.webhookOutbox.create({
      data: {
        eventType: 'boq.approved',
        projectId: boq.projectId,
        aggregateType: 'BoqHeader',
        aggregateId: boq.id,
        idempotencyKey,
        payload: outboxPayload,
        status: 'PENDING',
      },
    });

    return updated;
  });

  return NextResponse.json({ boq: approved });
}
