import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { calculateBoqItemLine, calculateRegionalUnitRates } from '@/lib/boqPricing';
import { ensureBoqSectionsInTx, recomputeBoqTotalsInTx } from '@/lib/boqService';
import { BOQ_FULL_INCLUDE, serializeBoqHeader } from '@/lib/boqSerializer';

const itemMutationSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('add'),
    catalogId: z.string().uuid(),
    quantity: z.number().positive(),
    notes: z.string().max(500).optional(),
  }),
  z.object({
    action: z.literal('update'),
    itemId: z.string().uuid(),
    quantity: z.number().positive(),
    notes: z.string().max(500).optional(),
  }),
  z.object({
    action: z.literal('delete'),
    itemId: z.string().uuid(),
  }),
]);

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession([
    'ESTIMATOR',
    'HR_ADMIN',
    'ENG_CIVIL',
    'ENG_MECHANICAL',
    'ENG_ELECTRICAL',
  ]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const body = await request.json();
  const parsed = itemMutationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid item mutation payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const boq = await prisma.boqHeader.findUnique({
    where: { id },
    include: { region: true },
  });

  if (!boq) {
    return NextResponse.json({ error: 'BoQ not found' }, { status: 404 });
  }
  if (boq.status !== 'DRAFT' && boq.status !== 'AI_AUDITED') {
    return NextResponse.json(
      { error: 'Only DRAFT or AI_AUDITED BoQ items can be modified.' },
      { status: 409 }
    );
  }

  const payload = parsed.data;
  const regionParams = {
    laborIndex: Number(boq.region.laborIndex),
    materialIndex: Number(boq.region.materialIndex),
    mobilizationCostPerTon: Number(boq.region.mobilizationCostPerTon),
  };

  try {
    await prisma.$transaction(async (tx) => {
      const sectionByDivision = await ensureBoqSectionsInTx(tx, boq.id);

      if (payload.action === 'add') {
        const catalog = await tx.materialCatalog.findUnique({
          where: { id: payload.catalogId },
        });
        if (!catalog) throw new Error('CATALOG_NOT_FOUND');

        const targetSectionId = sectionByDivision.get(catalog.division);
        const section = targetSectionId
          ? await tx.boqDivisionSection.findUnique({ where: { id: targetSectionId } })
          : null;

        if (
          section &&
          auth.session.role !== section.assignedRole &&
          auth.session.role !== 'ESTIMATOR' &&
          auth.session.role !== 'HR_ADMIN'
        ) {
          throw new Error('FORBIDDEN_SECTION');
        }

        const defaults = calculateRegionalUnitRates(
          {
            baseMaterialRate: Number(catalog.baseMaterialRate),
            baseLaborRate: Number(catalog.baseLaborRate),
          },
          regionParams
        );
        const eqRate = Math.round(Number(catalog.baseEquipmentRate) || 0);
        const calc = calculateBoqItemLine(
          payload.quantity,
          defaults.defaultMaterialRate,
          defaults.defaultLaborRate,
          Number(catalog.weightKgPerUnit),
          eqRate
        );

        await tx.boqItem.create({
          data: {
            boqHeaderId: boq.id,
            sectionId: targetSectionId ?? null,
            catalogId: catalog.id,
            itemName: catalog.name,
            unit: catalog.unit,
            quantity: payload.quantity,
            defaultMaterialRate: defaults.defaultMaterialRate,
            defaultLaborRate: defaults.defaultLaborRate,
            materialUnitRate: calc.materialUnitRate,
            laborUnitRate: calc.laborUnitRate,
            equipmentUnitRate: calc.equipmentUnitRate,
            equipmentTotal: calc.equipmentTotal,
            isManuallyEdited: false,
            unitRateApplied: calc.unitRateApplied,
            totalCost: calc.totalCost,
            notes: payload.notes ?? null,
          },
        });
      } else {
        const existing = await tx.boqItem.findFirst({
          where: { id: payload.itemId, boqHeaderId: boq.id },
          include: { section: true },
        });
        if (!existing) throw new Error('ITEM_NOT_FOUND');

        if (
          existing.section &&
          auth.session.role !== existing.section.assignedRole &&
          auth.session.role !== 'ESTIMATOR' &&
          auth.session.role !== 'HR_ADMIN'
        ) {
          throw new Error('FORBIDDEN_SECTION');
        }

        if (payload.action === 'update') {
          await tx.boqItem.update({
            where: { id: existing.id },
            data: {
              quantity: payload.quantity,
              ...(payload.notes !== undefined ? { notes: payload.notes } : {}),
            },
          });
        } else if (payload.action === 'delete') {
          await tx.boqItem.delete({
            where: { id: existing.id },
          });
        }
      }

      await recomputeBoqTotalsInTx(tx, boq.id);
    });

    const [freshBoq, baseRegion] = await Promise.all([
      prisma.boqHeader.findUniqueOrThrow({
        where: { id: boq.id },
        include: BOQ_FULL_INCLUDE,
      }),
      prisma.region.findUnique({ where: { code: 'BANTEN-CIKANDE' } }),
    ]);

    return NextResponse.json({ boq: serializeBoqHeader(freshBoq, baseRegion) });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'CATALOG_NOT_FOUND') {
        return NextResponse.json({ error: 'Catalog item not found' }, { status: 404 });
      }
      if (err.message === 'ITEM_NOT_FOUND') {
        return NextResponse.json({ error: 'BoQ item not found' }, { status: 404 });
      }
      if (err.message === 'FORBIDDEN_SECTION') {
        return NextResponse.json(
          { error: 'Forbidden: cannot mutate another division BoQ section' },
          { status: 403 }
        );
      }
    }
    console.error('BoQ item update error:', err);
    return NextResponse.json({ error: 'Failed to update BoQ items' }, { status: 500 });
  }
}
