import type { BoqDivision, Prisma, Region } from '@prisma/client';
import { BOQ_DIVISIONS } from './businessModules';
import { calculateBoqItemLine, calculateRegionalUnitRates } from './boqPricing';

export async function ensureBoqSectionsInTx(
  tx: Prisma.TransactionClient,
  boqHeaderId: string
) {
  const existing = await tx.boqDivisionSection.findMany({
    where: { boqHeaderId },
    select: { id: true, division: true },
  });
  const byDivision = new Map<BoqDivision, string>(
    existing.map((s) => [s.division, s.id])
  );

  for (const meta of BOQ_DIVISIONS) {
    if (!byDivision.has(meta.division)) {
      const created = await tx.boqDivisionSection.create({
        data: {
          boqHeaderId,
          division: meta.division,
          assignedRole: meta.assignedRole,
          status: 'NOT_STARTED',
        },
      });
      byDivision.set(meta.division, created.id);
    }
  }

  return byDivision;
}

/**
 * Recomputes all line items, division section subtotals, and header totals atomically inside a Prisma transaction.
 * Passing `switchedTargetRegion` recalculates baseline Material/Upah defaults while preserving engineer HITL manual overrides.
 */
export async function recomputeBoqTotalsInTx(
  tx: Prisma.TransactionClient,
  boqHeaderId: string,
  switchedTargetRegion?: Region
) {
  const header = await tx.boqHeader.findUnique({
    where: { id: boqHeaderId },
    include: { region: true },
  });
  if (!header) {
    throw new Error('BOQ_NOT_FOUND');
  }

  const activeRegion = switchedTargetRegion ?? header.region;
  const regionParams = {
    laborIndex: Number(activeRegion.laborIndex),
    materialIndex: Number(activeRegion.materialIndex),
    mobilizationCostPerTon: Number(activeRegion.mobilizationCostPerTon),
  };

  await ensureBoqSectionsInTx(tx, boqHeaderId);

  const [sections, items] = await Promise.all([
    tx.boqDivisionSection.findMany({
      where: { boqHeaderId },
    }),
    tx.boqItem.findMany({
      where: { boqHeaderId },
      include: { catalog: true },
      orderBy: [{ lineNo: 'asc' }, { itemName: 'asc' }],
    }),
  ]);

  const sectionAccum = new Map<
    string,
    { subtotalMaterial: number; subtotalLabor: number; sectionTotal: number; nextLineNo: number }
  >();
  for (const sec of sections) {
    sectionAccum.set(sec.id, {
      subtotalMaterial: 0,
      subtotalLabor: 0,
      sectionTotal: 0,
      nextLineNo: 1,
    });
  }

  let subtotalDirect = 0;
  let totalWeightKg = 0;

  for (const item of items) {
    let defaultMat = Number(item.defaultMaterialRate);
    let defaultLab = Number(item.defaultLaborRate);
    let matRate = Number(item.materialUnitRate);
    let labRate = Number(item.laborUnitRate);

    if (switchedTargetRegion && item.catalog) {
      const defaults = calculateRegionalUnitRates(
        {
          baseMaterialRate: Number(item.catalog.baseMaterialRate),
          baseLaborRate: Number(item.catalog.baseLaborRate),
        },
        regionParams
      );
      defaultMat = defaults.defaultMaterialRate;
      defaultLab = defaults.defaultLaborRate;

      // Preserve engineer HITL overrides during region switch unless reset explicitly
      if (!item.isManuallyEdited) {
        matRate = defaultMat;
        labRate = defaultLab;
      }
    }

    const weightKg = item.catalog ? Number(item.catalog.weightKgPerUnit) : 0;
    const calc = calculateBoqItemLine(Number(item.quantity), matRate, labRate, weightKg);

    let assignedLineNo = item.lineNo;
    if (item.sectionId && sectionAccum.has(item.sectionId)) {
      const bucket = sectionAccum.get(item.sectionId)!;
      assignedLineNo = bucket.nextLineNo;
      bucket.nextLineNo += 1;
      bucket.subtotalMaterial += calc.subtotalMaterial;
      bucket.subtotalLabor += calc.subtotalLabor;
      bucket.sectionTotal += calc.totalCost;
    }

    await tx.boqItem.update({
      where: { id: item.id },
      data: {
        lineNo: assignedLineNo,
        defaultMaterialRate: defaultMat,
        defaultLaborRate: defaultLab,
        materialUnitRate: calc.materialUnitRate,
        laborUnitRate: calc.laborUnitRate,
        unitRateApplied: calc.unitRateApplied,
        totalCost: calc.totalCost,
      },
    });

    subtotalDirect += calc.totalCost;
    totalWeightKg += Number(item.quantity) * weightKg;
  }

  for (const sec of sections) {
    const bucket = sectionAccum.get(sec.id)!;
    await tx.boqDivisionSection.update({
      where: { id: sec.id },
      data: {
        subtotalMaterial: bucket.subtotalMaterial,
        subtotalLabor: bucket.subtotalLabor,
        sectionTotal: bucket.sectionTotal,
      },
    });
  }

  const mobilizationTotal = Math.round(
    (totalWeightKg / 1000) * Number(activeRegion.mobilizationCostPerTon)
  );
  const grandTotal = subtotalDirect + mobilizationTotal;

  return tx.boqHeader.update({
    where: { id: boqHeaderId },
    data: {
      regionId: activeRegion.id,
      subtotalDirect,
      mobilizationTotal,
      grandTotal,
    },
    include: {
      region: true,
      project: { select: { id: true, code: true, name: true } },
      sections: {
        include: {
          submittedBy: { select: { id: true, fullName: true, role: true } },
          approvedBy: { select: { id: true, fullName: true, role: true } },
          items: {
            include: { catalog: true },
            orderBy: [{ lineNo: 'asc' }, { itemName: 'asc' }],
          },
        },
      },
      items: {
        include: { catalog: true },
        orderBy: [{ lineNo: 'asc' }, { itemName: 'asc' }],
      },
    },
  });
}
