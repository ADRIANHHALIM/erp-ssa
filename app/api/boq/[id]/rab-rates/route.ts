import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { calculateBoqRabSummary } from '@/lib/boqPricing';
import { BOQ_FULL_INCLUDE, serializeBoqHeader } from '@/lib/boqSerializer';

const rabRatesSchema = z.object({
  ohpPercent: z.number().min(0).max(50).optional(),
  contingencyPercent: z.number().min(0).max(30).optional(),
  ppnPercent: z.number().min(0).max(20).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(['ESTIMATOR', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = rabRatesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid RAB percentage payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const boq = await prisma.boqHeader.findUnique({
    where: { id },
    include: {
      sections: { select: { id: true, division: true } },
      items: true,
    },
  });

  if (!boq) {
    return NextResponse.json({ error: 'BoQ not found' }, { status: 404 });
  }

  if (boq.status === 'APPROVED' || boq.status === 'CONVERTED_TO_PR') {
    return NextResponse.json(
      { error: 'Cannot change RAB tax/overhead rates after BoQ approval.' },
      { status: 409 }
    );
  }

  const ohpPercent = parsed.data.ohpPercent ?? Number(boq.ohpPercent);
  const contingencyPercent = parsed.data.contingencyPercent ?? Number(boq.contingencyPercent);
  const ppnPercent = parsed.data.ppnPercent ?? Number(boq.ppnPercent);

  const sectionDivisionById = new Map(boq.sections.map((s) => [s.id, s.division]));
  const rabSummary = calculateBoqRabSummary(
    boq.items.map((it) => ({
      division: it.sectionId ? sectionDivisionById.get(it.sectionId) : undefined,
      quantity: Number(it.quantity),
      materialUnitRate: Number(it.materialUnitRate),
      laborUnitRate: Number(it.laborUnitRate),
      equipmentUnitRate: Number(it.equipmentUnitRate),
      equipmentTotal: Number(it.equipmentTotal),
      totalCost: Number(it.totalCost),
    })),
    {
      mobilizationTotal: Number(boq.mobilizationTotal),
      ohpPercent,
      contingencyPercent,
      ppnPercent,
    }
  );

  await prisma.boqHeader.update({
    where: { id: boq.id },
    data: {
      ohpPercent,
      contingencyPercent,
      ppnPercent,
      directCostTotal: rabSummary.directCostTotal,
      indirectCostTotal: rabSummary.indirectCostTotal,
      equipmentTotal: rabSummary.equipmentTotal,
      grandTotalWithTax: rabSummary.grandTotalWithTax,
    },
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
