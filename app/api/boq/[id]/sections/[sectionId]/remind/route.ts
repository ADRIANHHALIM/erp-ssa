import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { BOQ_REVIEWER_ROLES, requireApiSession } from '@/lib/auth';
import { BOQ_DIVISION_MAP } from '@/lib/businessModules';
import { enqueueOutboxEvent, dispatchOutboxById } from '@/lib/webhook';
import { BOQ_FULL_INCLUDE, serializeBoqHeader } from '@/lib/boqSerializer';

const remindSchema = z.object({
  message: z.string().max(400).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; sectionId: string }> }
) {
  const auth = await requireApiSession(BOQ_REVIEWER_ROLES);
  if (auth.errorResponse) return auth.errorResponse;

  const { id, sectionId } = await context.params;
  const body = await request.json().catch(() => ({}));
  const parsed = remindSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid reminder payload' }, { status: 400 });
  }

  const section = await prisma.boqDivisionSection.findUnique({
    where: { id: sectionId },
    include: {
      boqHeader: {
        include: { project: { select: { id: true, code: true, name: true } } },
      },
    },
  });

  if (!section || section.boqHeaderId !== id) {
    return NextResponse.json({ error: 'BoQ division section not found' }, { status: 404 });
  }

  if (section.status === 'SUBMITTED' || section.status === 'APPROVED') {
    return NextResponse.json(
      { error: `Tidak perlu reminder: divisi sudah berstatus ${section.status}.` },
      { status: 409 }
    );
  }

  const meta = BOQ_DIVISION_MAP[section.division];
  const customNote = parsed.data.message?.trim();
  const reminderMessage =
    customNote ||
    `Pengingat dari ${auth.session.fullName} (${auth.session.role}): Mohon segera melengkapi & submit BoQ ${meta.label} untuk proyek ${section.boqHeader.project.code} agar Master BoQ dapat digabungkan.`;

  const idempotencyKey = `boq-remind-${section.id}-${randomUUID()}`;
  const outboxPayload = {
    boqId: section.boqHeaderId,
    sectionId: section.id,
    division: section.division,
    divisionLabel: meta.label,
    targetRole: section.assignedRole,
    projectId: section.boqHeader.projectId,
    projectCode: section.boqHeader.project.code,
    currentStatus: section.status,
    message: reminderMessage,
    sentBy: auth.session.fullName,
  };

  const outbox = await prisma.$transaction(async (tx) => {
    await tx.boqDivisionSection.update({
      where: { id: section.id },
      data: { lastRemindedAt: new Date() },
    });

    await tx.notification.create({
      data: {
        projectId: section.boqHeader.projectId,
        targetRole: section.assignedRole,
        senderId: auth.session.sub,
        type: 'BOQ_REMINDER',
        title: `Reminder Submit BoQ: ${meta.shortLabel}`,
        message: reminderMessage,
        actionUrl: '/dashboard/boq',
      },
    });

    const createdOutbox = await enqueueOutboxEvent(tx, {
      eventType: 'boq.division_reminder',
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
        action: 'BOQ_DIVISION_REMINDER_SENT',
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
