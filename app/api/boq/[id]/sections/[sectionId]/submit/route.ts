import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { BOQ_DIVISION_MAP } from '@/lib/businessModules';
import { enqueueOutboxEvent, dispatchOutboxById } from '@/lib/webhook';
import { BOQ_FULL_INCLUDE, serializeBoqHeader } from '@/lib/boqSerializer';
import { createBoqRevisionSnapshotInTx } from '@/lib/boqService';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string; sectionId: string }> }
) {
  const auth = await requireApiSession([
    'ESTIMATOR',
    'HR_ADMIN',
    'ENG_CIVIL',
    'ENG_MECHANICAL',
    'ENG_ELECTRICAL',
  ]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id, sectionId } = await context.params;
  const section = await prisma.boqDivisionSection.findUnique({
    where: { id: sectionId },
    include: {
      boqHeader: {
        include: { project: { select: { id: true, code: true, name: true } } },
      },
      items: true,
    },
  });

  if (!section || section.boqHeaderId !== id) {
    return NextResponse.json({ error: 'BoQ division section not found' }, { status: 404 });
  }

  const isAllowed =
    auth.session.role === section.assignedRole ||
    auth.session.role === 'ESTIMATOR' ||
    auth.session.role === 'HR_ADMIN';

  if (!isAllowed) {
    return NextResponse.json(
      { error: `Forbidden: Only ${section.assignedRole}, ESTIMATOR, or HR_ADMIN may submit this section.` },
      { status: 403 }
    );
  }

  if (section.status === 'SUBMITTED' || section.status === 'APPROVED') {
    return NextResponse.json(
      { error: `Section is already ${section.status}.` },
      { status: 409 }
    );
  }

  if (section.items.length === 0) {
    return NextResponse.json(
      { error: 'Tambahkan minimal 1 item pekerjaan sebelum submit ke HR / Central Admin.' },
      { status: 400 }
    );
  }

  const meta = BOQ_DIVISION_MAP[section.division];
  const editedCount = section.items.filter((i) => i.isManuallyEdited).length;
  const idempotencyKey = `boq-div-sub-${section.id}-${randomUUID()}`;

  const outboxPayload = {
    boqId: section.boqHeaderId,
    sectionId: section.id,
    division: section.division,
    divisionLabel: meta.label,
    projectId: section.boqHeader.projectId,
    projectCode: section.boqHeader.project.code,
    sectionTotal: Number(section.sectionTotal),
    subtotalMaterial: Number(section.subtotalMaterial),
    subtotalLabor: Number(section.subtotalLabor),
    itemCount: section.items.length,
    manuallyEditedCount: editedCount,
    submittedBy: auth.session.fullName,
  };

  const outbox = await prisma.$transaction(async (tx) => {
    await tx.boqDivisionSection.update({
      where: { id: section.id },
      data: {
        status: 'SUBMITTED',
        submittedById: auth.session.sub,
        submittedAt: new Date(),
      },
    });

    await createBoqRevisionSnapshotInTx(tx, {
      boqId: section.boqHeaderId,
      sectionId: section.id,
      division: section.division,
      createdById: auth.session.sub,
      labelPrefix: 'Submitted',
    });

    await tx.notification.createMany({
      data: [
        {
          projectId: section.boqHeader.projectId,
          targetRole: 'HR_ADMIN',
          senderId: auth.session.sub,
          type: 'BOQ_SUBMITTED',
          title: `BoQ Submitted: ${meta.shortLabel}`,
          message: `${auth.session.fullName} telah mengirim BoQ ${meta.label} (${section.boqHeader.project.code}) senilai Rp ${Math.round(Number(section.sectionTotal)).toLocaleString('id-ID')}.`,
          actionUrl: '/dashboard/boq',
        },
        {
          projectId: section.boqHeader.projectId,
          targetRole: 'ESTIMATOR',
          senderId: auth.session.sub,
          type: 'BOQ_SUBMITTED',
          title: `Review BoQ: ${meta.shortLabel}`,
          message: `${meta.label} (${section.boqHeader.project.code}) siap diperiksa (${editedCount} item override manual).`,
          actionUrl: '/dashboard/boq',
        },
      ],
    });

    const createdOutbox = await enqueueOutboxEvent(tx, {
      eventType: 'boq.division_submitted',
      projectId: section.boqHeader.projectId,
      aggregateType: 'BoqDivisionSection',
      aggregateId: section.id,
      idempotencyKey,
      payload: outboxPayload,
    });

    await tx.auditLog.create({
      data: {
        projectId: section.boqHeader.projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'BOQ_DIVISION_SUBMITTED',
        entityType: 'BoqDivisionSection',
        entityId: section.id,
        metadata: outboxPayload,
      },
    });

    return createdOutbox;
  });

  await dispatchOutboxById(outbox.id).catch(() => {});

  const [freshBoq, baseRegion] = await Promise.all([
    prisma.boqHeader.findUniqueOrThrow({
      where: { id: section.boqHeaderId },
      include: BOQ_FULL_INCLUDE,
    }),
    prisma.region.findUnique({ where: { code: 'BANTEN-CIKANDE' } }),
  ]);

  return NextResponse.json({ boq: serializeBoqHeader(freshBoq, baseRegion) });
}
