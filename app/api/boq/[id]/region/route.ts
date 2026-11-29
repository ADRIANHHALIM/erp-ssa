import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { BOQ_REVIEWER_ROLES, requireApiSession } from '@/lib/auth';
import { recomputeBoqTotalsInTx } from '@/lib/boqService';
import { BOQ_FULL_INCLUDE, serializeBoqHeader } from '@/lib/boqSerializer';

const switchRegionSchema = z.object({
  regionId: z.string().uuid(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(BOQ_REVIEWER_ROLES);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const body = await request.json();
  const parsed = switchRegionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid regionId is required' }, { status: 400 });
  }

  const [boq, targetRegion] = await Promise.all([
    prisma.boqHeader.findUnique({ where: { id }, include: { region: true } }),
    prisma.region.findUnique({ where: { id: parsed.data.regionId } }),
  ]);

  if (!boq || !targetRegion) {
    return NextResponse.json({ error: 'BoQ or Region not found' }, { status: 404 });
  }

  if (boq.status !== 'DRAFT' && boq.status !== 'AI_AUDITED') {
    return NextResponse.json(
      { error: 'Cannot switch pricing region after BoQ approval.' },
      { status: 409 }
    );
  }

  await prisma.$transaction(async (tx) => {
    const result = await recomputeBoqTotalsInTx(tx, boq.id, targetRegion);

    await tx.auditLog.create({
      data: {
        projectId: boq.projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'BOQ_REGION_SWITCHED',
        entityType: 'BoqHeader',
        entityId: boq.id,
        metadata: {
          fromRegion: boq.region.code,
          toRegion: targetRegion.code,
          previousGrandTotal: Number(boq.grandTotal),
          newGrandTotal: Number(result.grandTotal),
        },
      },
    });
  });

  const [freshBoq, baseRegion] = await Promise.all([
    prisma.boqHeader.findUniqueOrThrow({
      where: { id: boq.id },
      include: BOQ_FULL_INCLUDE,
    }),
    prisma.region.findUnique({ where: { code: 'BANTEN-CIKANDE' } }),
  ]);

  return NextResponse.json({ boq: serializeBoqHeader(freshBoq, baseRegion) });
}
