import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { calculateBoqItemLine, calculateRegionalUnitRates } from '@/lib/boqPricing';
import { recomputeBoqTotalsInTx } from '@/lib/boqService';
import { BOQ_FULL_INCLUDE, serializeBoqHeader } from '@/lib/boqSerializer';

const sectionMutationSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('add'),
    catalogId: z.string().uuid().optional().nullable(),
    itemName: z.string().min(2).max(255).optional(),
    unit: z.string().min(1).max(40).optional(),
    quantity: z.number().positive(),
    materialUnitRate: z.number().min(0).optional(),
    laborUnitRate: z.number().min(0).optional(),
    equipmentUnitRate: z.number().min(0).optional(),
    overrideReason: z.string().max(255).optional(),
    notes: z.string().max(500).optional(),
  }),
  z.object({
    action: z.literal('update'),
    itemId: z.string().uuid(),
    itemName: z.string().min(2).max(255).optional(),
    unit: z.string().min(1).max(40).optional(),
    quantity: z.number().positive().optional(),
    materialUnitRate: z.number().min(0).optional(),
    laborUnitRate: z.number().min(0).optional(),
    equipmentUnitRate: z.number().min(0).optional(),
    overrideReason: z.string().max(255).optional().nullable(),
    notes: z.string().max(500).optional().nullable(),
  }),
  z.object({
    action: z.literal('resetRate'),
    itemId: z.string().uuid(),
  }),
  z.object({
    action: z.literal('delete'),
    itemId: z.string().uuid(),
  }),
]);

export async function PATCH(
  request: NextRequest,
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
  const body = await request.json();
  const parsed = sectionMutationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid section item payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const section = await prisma.boqDivisionSection.findUnique({
    where: { id: sectionId },
    include: {
      boqHeader: { include: { region: true } },
    },
  });

  if (!section || section.boqHeaderId !== id) {
    return NextResponse.json({ error: 'BoQ division section not found' }, { status: 404 });
  }

  const isAllowedForSection =
    auth.session.role === section.assignedRole ||
    auth.session.role === 'ESTIMATOR' ||
    auth.session.role === 'HR_ADMIN';

  if (!isAllowedForSection) {
    return NextResponse.json(
      {
        error: `Forbidden: Role ${auth.session.role} cannot mutate ${section.division} (owned by ${section.assignedRole}).`,
      },
      { status: 403 }
    );
  }

  const boq = section.boqHeader;
  if (boq.status !== 'DRAFT' && boq.status !== 'AI_AUDITED') {
    return NextResponse.json(
      { error: 'Cannot edit items after Master BoQ has been approved.' },
      { status: 409 }
    );
  }

  if (section.status === 'SUBMITTED' || section.status === 'APPROVED') {
    return NextResponse.json(
      { error: `Division section is locked while status is ${section.status}.` },
      { status: 409 }
    );
  }

  const payload = parsed.data;
  const regionParams = {
    materialIndex: Number(boq.region.materialIndex),
    laborIndex: Number(boq.region.laborIndex),
    mobilizationCostPerTon: Number(boq.region.mobilizationCostPerTon),
  };

  try {
    await prisma.$transaction(async (tx) => {
      if (payload.action === 'add') {
        let itemName = payload.itemName?.trim() ?? '';
        let unit = payload.unit?.trim() ?? '';
        let defaultMat = Math.round(payload.materialUnitRate ?? 0);
        let defaultLab = Math.round(payload.laborUnitRate ?? 0);
        let matRate = defaultMat;
        let labRate = defaultLab;
        let eqRate = Math.round(payload.equipmentUnitRate ?? 0);
        let isManuallyEdited = false;
        let weightKg = 0;

        if (payload.catalogId) {
          const catalog = await tx.materialCatalog.findUnique({
            where: { id: payload.catalogId },
          });
          if (!catalog) throw new Error('CATALOG_NOT_FOUND');

          itemName = itemName || catalog.name;
          unit = unit || catalog.unit;
          weightKg = Number(catalog.weightKgPerUnit);

          const defaults = calculateRegionalUnitRates(
            {
              baseMaterialRate: Number(catalog.baseMaterialRate),
              baseLaborRate: Number(catalog.baseLaborRate),
            },
            regionParams
          );
          defaultMat = defaults.defaultMaterialRate;
          defaultLab = defaults.defaultLaborRate;
          const defaultEq = Math.round(Number(catalog.baseEquipmentRate) || 0);
          matRate = payload.materialUnitRate !== undefined ? Math.round(payload.materialUnitRate) : defaultMat;
          labRate = payload.laborUnitRate !== undefined ? Math.round(payload.laborUnitRate) : defaultLab;
          eqRate = payload.equipmentUnitRate !== undefined ? Math.round(payload.equipmentUnitRate) : defaultEq;
          isManuallyEdited = matRate !== defaultMat || labRate !== defaultLab || eqRate !== defaultEq;
        } else if (!itemName || !unit) {
          throw new Error('CUSTOM_ITEM_FIELDS_REQUIRED');
        }

        const existingCount = await tx.boqItem.count({
          where: { sectionId: section.id },
        });
        const calc = calculateBoqItemLine(payload.quantity, matRate, labRate, weightKg, eqRate);

        await tx.boqItem.create({
          data: {
            boqHeaderId: boq.id,
            sectionId: section.id,
            lineNo: existingCount + 1,
            catalogId: payload.catalogId ?? null,
            itemName,
            unit,
            quantity: payload.quantity,
            materialUnitRate: calc.materialUnitRate,
            laborUnitRate: calc.laborUnitRate,
            equipmentUnitRate: calc.equipmentUnitRate,
            equipmentTotal: calc.equipmentTotal,
            defaultMaterialRate: defaultMat,
            defaultLaborRate: defaultLab,
            isManuallyEdited,
            overrideReason: isManuallyEdited ? payload.overrideReason ?? null : null,
            unitRateApplied: calc.unitRateApplied,
            totalCost: calc.totalCost,
            notes: payload.notes ?? null,
          },
        });
      } else if (payload.action === 'update') {
        const existing = await tx.boqItem.findFirst({
          where: { id: payload.itemId, sectionId: section.id, boqHeaderId: boq.id },
          include: { catalog: true },
        });
        if (!existing) throw new Error('ITEM_NOT_FOUND');

        let defaultMat = Number(existing.defaultMaterialRate);
        let defaultLab = Number(existing.defaultLaborRate);

        if (existing.catalog) {
          const defaults = calculateRegionalUnitRates(
            {
              baseMaterialRate: Number(existing.catalog.baseMaterialRate),
              baseLaborRate: Number(existing.catalog.baseLaborRate),
            },
            regionParams
          );
          defaultMat = defaults.defaultMaterialRate;
          defaultLab = defaults.defaultLaborRate;
        }

        const nextQty = payload.quantity ?? Number(existing.quantity);
        const nextMat =
          payload.materialUnitRate !== undefined
            ? Math.round(payload.materialUnitRate)
            : Number(existing.materialUnitRate);
        const nextLab =
          payload.laborUnitRate !== undefined
            ? Math.round(payload.laborUnitRate)
            : Number(existing.laborUnitRate);
        const nextEq =
          payload.equipmentUnitRate !== undefined
            ? Math.round(payload.equipmentUnitRate)
            : Number(existing.equipmentUnitRate);
        const defaultEq = existing.catalog ? Math.round(Number(existing.catalog.baseEquipmentRate) || 0) : 0;

        const isManuallyEdited = nextMat !== defaultMat || nextLab !== defaultLab || nextEq !== defaultEq;
        const weightKg = existing.catalog ? Number(existing.catalog.weightKgPerUnit) : 0;
        const calc = calculateBoqItemLine(nextQty, nextMat, nextLab, weightKg, nextEq);

        await tx.boqItem.update({
          where: { id: existing.id },
          data: {
            ...(payload.itemName !== undefined ? { itemName: payload.itemName.trim() } : {}),
            ...(payload.unit !== undefined ? { unit: payload.unit.trim() } : {}),
            quantity: nextQty,
            defaultMaterialRate: defaultMat,
            defaultLaborRate: defaultLab,
            materialUnitRate: calc.materialUnitRate,
            laborUnitRate: calc.laborUnitRate,
            equipmentUnitRate: calc.equipmentUnitRate,
            equipmentTotal: calc.equipmentTotal,
            isManuallyEdited,
            ...(payload.overrideReason !== undefined
              ? { overrideReason: payload.overrideReason }
              : {}),
            unitRateApplied: calc.unitRateApplied,
            totalCost: calc.totalCost,
            ...(payload.notes !== undefined ? { notes: payload.notes } : {}),
          },
        });
      } else if (payload.action === 'resetRate') {
        const existing = await tx.boqItem.findFirst({
          where: { id: payload.itemId, sectionId: section.id, boqHeaderId: boq.id },
          include: { catalog: true },
        });
        if (!existing) throw new Error('ITEM_NOT_FOUND');

        let defaultMat = Number(existing.defaultMaterialRate);
        let defaultLab = Number(existing.defaultLaborRate);

        if (existing.catalog) {
          const defaults = calculateRegionalUnitRates(
            {
              baseMaterialRate: Number(existing.catalog.baseMaterialRate),
              baseLaborRate: Number(existing.catalog.baseLaborRate),
            },
            regionParams
          );
          defaultMat = defaults.defaultMaterialRate;
          defaultLab = defaults.defaultLaborRate;
        }

        const weightKg = existing.catalog ? Number(existing.catalog.weightKgPerUnit) : 0;
        const defaultEq = existing.catalog ? Math.round(Number(existing.catalog.baseEquipmentRate) || 0) : 0;
        const calc = calculateBoqItemLine(
          Number(existing.quantity),
          defaultMat,
          defaultLab,
          weightKg,
          defaultEq
        );

        await tx.boqItem.update({
          where: { id: existing.id },
          data: {
            defaultMaterialRate: defaultMat,
            defaultLaborRate: defaultLab,
            materialUnitRate: calc.materialUnitRate,
            laborUnitRate: calc.laborUnitRate,
            equipmentUnitRate: calc.equipmentUnitRate,
            equipmentTotal: calc.equipmentTotal,
            isManuallyEdited: false,
            overrideReason: null,
            unitRateApplied: calc.unitRateApplied,
            totalCost: calc.totalCost,
          },
        });
      } else if (payload.action === 'delete') {
        const existing = await tx.boqItem.findFirst({
          where: { id: payload.itemId, sectionId: section.id, boqHeaderId: boq.id },
        });
        if (!existing) throw new Error('ITEM_NOT_FOUND');

        await tx.boqItem.delete({
          where: { id: existing.id },
        });
      }

      const remainingCount = await tx.boqItem.count({
        where: { sectionId: section.id },
      });

      const nextStatus =
        remainingCount === 0
          ? 'NOT_STARTED'
          : section.status === 'NOT_STARTED' || section.status === 'REVISION_REQUESTED'
          ? 'DRAFT'
          : section.status;

      await tx.boqDivisionSection.update({
        where: { id: section.id },
        data: { status: nextStatus },
      });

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
        return NextResponse.json(
          { error: 'BoQ item does not belong to this division section' },
          { status: 404 }
        );
      }
      if (err.message === 'CUSTOM_ITEM_FIELDS_REQUIRED') {
        return NextResponse.json(
          { error: 'Custom line items require itemName and unit' },
          { status: 400 }
        );
      }
    }
    console.error('Section item mutation error:', err);
    return NextResponse.json({ error: 'Failed to update division BoQ items' }, { status: 500 });
  }
}
