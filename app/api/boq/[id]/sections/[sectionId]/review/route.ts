import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { BOQ_REVIEWER_ROLES, requireApiSession } from '@/lib/auth';
import { BOQ_DIVISION_MAP } from '@/lib/businessModules';
import { BOQ_FULL_INCLUDE, serializeBoqHeader } from '@/lib/boqSerializer';
import { createBoqRevisionSnapshotInTx } from '@/lib/boqService';

const reviewSchema = z.object({
  decision: z.enum(['APPROVED', 'REVISION_REQUESTED']),
  reviewNotes: z.string().max(500).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; sectionId: string }> }
) {
  const auth = await requireApiSession(BOQ_REVIEWER_ROLES);
  if (auth.errorResponse) return auth.errorResponse;

  const { id, sectionId } = await context.params;
  const body = await request.json();
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Valid decision (APPROVED | REVISION_REQUESTED) required' },
      { status: 400 }
    );
  }

  const section = await prisma.boqDivisionSection.findUnique({
    where: { id: sectionId },
    include: {
      boqHeader: {
        include: { project: { select: { id: true, code: true, name: true } } },
      },
      items: { select: { id: true } },
    },
  });

  if (!section || section.boqHeaderId !== id) {
    return NextResponse.json({ error: 'BoQ division section not found' }, { status: 404 });
  }

  if (parsed.data.decision === 'APPROVED' && section.status !== 'SUBMITTED') {
    return NextResponse.json(
      { error: 'Hanya section berstatus SUBMITTED yang dapat di-Approve.' },
      { status: 409 }
    );
  }

  if (
    parsed.data.decision === 'REVISION_REQUESTED' &&
    section.status !== 'SUBMITTED' &&
    section.status !== 'APPROVED'
  ) {
    return NextResponse.json(
      { error: 'Revisi hanya dapat diminta setelah divisi mengirim atau menyetujui section.' },
      { status: 409 }
    );
  }

  const meta = BOQ_DIVISION_MAP[section.division];
  const isApproved = parsed.data.decision === 'APPROVED';
  const notesText = parsed.data.reviewNotes?.trim() || null;

  await prisma.$transaction(async (tx) => {
    await tx.boqDivisionSection.update({
      where: { id: section.id },
      data: {
        status: parsed.data.decision,
        approvedById: isApproved ? auth.session.sub : null,
        approvedAt: isApproved ? new Date() : null,
        reviewNotes: notesText,
      },
    });

    if (!isApproved) {
      await createBoqRevisionSnapshotInTx(tx, {
        boqId: section.boqHeaderId,
        sectionId: section.id,
        division: section.division,
        createdById: auth.session.sub,
        labelPrefix: 'Revision Requested',
        reviewNotes: notesText,
      });
    }

    await tx.notification.create({
      data: {
        projectId: section.boqHeader.projectId,
        targetRole: section.assignedRole,
        senderId: auth.session.sub,
        type: isApproved ? 'BOQ_APPROVED' : 'BOQ_REVISION',
        title: isApproved
          ? `BoQ Approved: ${meta.shortLabel}`
          : `Revisi Diminta: ${meta.shortLabel}`,
        message: isApproved
          ? `BoQ ${meta.label} untuk ${section.boqHeader.project.code} telah disetujui oleh ${auth.session.fullName}.`
          : `Revisi diminta pada BoQ ${meta.label} (${section.boqHeader.project.code}): ${
              notesText ?? 'Periksa volume & harga satuan.'
            }`,
        actionUrl: '/dashboard/boq',
      },
    });

    await tx.auditLog.create({
      data: {
        projectId: section.boqHeader.projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: isApproved ? 'BOQ_DIVISION_APPROVED' : 'BOQ_DIVISION_REVISION_REQUESTED',
        entityType: 'BoqDivisionSection',
        entityId: section.id,
        metadata: {
          division: section.division,
          decision: parsed.data.decision,
          reviewNotes: notesText,
        },
      },
    });
  });

  const [freshBoq, baseRegion] = await Promise.all([
    prisma.boqHeader.findUniqueOrThrow({
      where: { id: section.boqHeaderId },
      include: BOQ_FULL_INCLUDE,
    }),
    prisma.region.findUnique({ where: { code: 'BANTEN-CIKANDE' } }),
  ]);

  return NextResponse.json({ boq: serializeBoqHeader(freshBoq, baseRegion) });
}
