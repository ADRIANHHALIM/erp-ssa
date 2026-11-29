import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { calculateBoqItemPrice } from '@/lib/boqPricing';
import { recomputeBoqTotalsInTx } from '@/lib/boqService';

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
  const auth = await requireApiSession(['ESTIMATOR', 'ENGINEER', 'HR_ADMIN']);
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

  try {
    const updated = await prisma.$transaction(async (tx) => {
      if (payload.action === 'add') {
        const catalog = await tx.materialCatalog.findUnique({
          where: { id: payload.catalogId },
        });
        if (!catalog) throw new Error('CATALOG_NOT_FOUND');

        const calc = calculateBoqItemPrice(
          {
            baseMaterialRate: Number(catalog.baseMaterialRate),
            baseLaborRate: Number(catalog.baseLaborRate),
            baseEquipmentRate: Number(catalog.baseEquipmentRate),
            weightKgPerUnit: Number(catalog.weightKgPerUnit),
          },
          {
            laborIndex: Number(boq.region.laborIndex),
            materialIndex: Number(boq.region.materialIndex),
            mobilizationCostPerTon: Number(boq.region.mobilizationCostPerTon),
          },
          payload.quantity
        );

        await tx.boqItem.create({
          data: {
            boqHeaderId: boq.id,
            catalogId: catalog.id,
            itemName: catalog.name,
            unit: catalog.unit,
            quantity: payload.quantity,
            unitRateApplied: calc.unitRateApplied,
            totalCost: calc.totalCost,
            notes: payload.notes ?? null,
          },
        });
      } else if (payload.action === 'update') {
        await tx.boqItem.update({
          where: { id: payload.itemId, boqHeaderId: boq.id },
          data: {
            quantity: payload.quantity,
            ...(payload.notes !== undefined ? { notes: payload.notes } : {}),
          },
        });
      } else if (payload.action === 'delete') {
        await tx.boqItem.delete({
          where: { id: payload.itemId, boqHeaderId: boq.id },
        });
      }

      return recomputeBoqTotalsInTx(tx, boq.id, boq.region);
    });

    return NextResponse.json({ boq: updated });
  } catch (err) {
    if (err instanceof Error && err.message === 'CATALOG_NOT_FOUND') {
      return NextResponse.json({ error: 'Catalog item not found' }, { status: 404 });
    }
    console.error('BoQ item update error:', err);
    return NextResponse.json({ error: 'Failed to update BoQ items' }, { status: 500 });
  }
}
