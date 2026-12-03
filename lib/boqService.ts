import type { BoqDivision, DivisionSubmissionStatus, Prisma, Region } from '@prisma/client';
import { BOQ_DIVISIONS } from './businessModules';
import { calculateBoqItemLine, calculateBoqRabSummary, calculateRegionalUnitRates } from './boqPricing';

const BPS_SYNC_ELIGIBLE_SECTION_STATUSES = new Set<DivisionSubmissionStatus>([
  'DRAFT',
  'NOT_STARTED',
  'REVISION_REQUESTED',
]);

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

interface RecalculateHeaderOptions {
  switchedTargetRegion?: Region;
  bpsSyncedRegion?: Region;
}

async function recalculateBoqHeaderInTx(
  tx: Prisma.TransactionClient,
  boqHeaderId: string,
  options: RecalculateHeaderOptions = {}
) {
  const header = await tx.boqHeader.findUnique({
    where: { id: boqHeaderId },
    include: { region: true },
  });
  if (!header) {
    throw new Error('BOQ_NOT_FOUND');
  }

  const activeRegion = options.switchedTargetRegion ?? options.bpsSyncedRegion ?? header.region;
  const regionParams = {
    laborIndex: Number(activeRegion.laborIndex),
    materialIndex: Number(activeRegion.materialIndex),
    mobilizationCostPerTon: Number(activeRegion.mobilizationCostPerTon),
  };

  await ensureBoqSectionsInTx(tx, boqHeaderId);

  const [sections, items] = await Promise.all([
    tx.boqDivisionSection.findMany({ where: { boqHeaderId } }),
    tx.boqItem.findMany({
      where: { boqHeaderId },
      include: { catalog: true },
      orderBy: [{ lineNo: 'asc' }, { itemName: 'asc' }],
    }),
  ]);

  const sectionStatusById = new Map(sections.map((s) => [s.id, s.status]));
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
  let updatedAutoItemsCount = 0;
  let preservedOverrideItemsCount = 0;

  for (const item of items) {
    let defaultMat = Number(item.defaultMaterialRate);
    let defaultLab = Number(item.defaultLaborRate);
    let matRate = Number(item.materialUnitRate);
    let labRate = Number(item.laborUnitRate);
    let eqRate = Number(item.equipmentUnitRate);

    const sectionStatus = item.sectionId ? sectionStatusById.get(item.sectionId) : undefined;
    const isBpsMutable =
      Boolean(options.bpsSyncedRegion) &&
      (!sectionStatus || BPS_SYNC_ELIGIBLE_SECTION_STATUSES.has(sectionStatus));

    if (options.switchedTargetRegion && item.catalog) {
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
        eqRate = Math.round(Number(item.catalog.baseEquipmentRate) || 0);
      }
    } else if (isBpsMutable && item.catalog) {
      const defaults = calculateRegionalUnitRates(
        {
          baseMaterialRate: Number(item.catalog.baseMaterialRate),
          baseLaborRate: Number(item.catalog.baseLaborRate),
        },
        regionParams
      );
      defaultMat = defaults.defaultMaterialRate;

      // Keep engineer HITL unit rates untouched while updating baseline defaultMaterialRate for variance tracking
      if (item.isManuallyEdited) {
        preservedOverrideItemsCount += 1;
      } else {
        matRate = defaultMat;
        updatedAutoItemsCount += 1;
      }
    }

    const weightKg = item.catalog ? Number(item.catalog.weightKgPerUnit) : 0;
    const calc = calculateBoqItemLine(Number(item.quantity), matRate, labRate, weightKg, eqRate);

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
        equipmentUnitRate: calc.equipmentUnitRate,
        equipmentTotal: calc.equipmentTotal,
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

  const sectionDivisionById = new Map(sections.map((s) => [s.id, s.division]));
  const refreshedItems = await tx.boqItem.findMany({
    where: { boqHeaderId },
    select: {
      sectionId: true,
      quantity: true,
      materialUnitRate: true,
      laborUnitRate: true,
      equipmentUnitRate: true,
      equipmentTotal: true,
      totalCost: true,
    },
  });

  const rabSummary = calculateBoqRabSummary(
    refreshedItems.map((it) => ({
      division: it.sectionId ? sectionDivisionById.get(it.sectionId) : undefined,
      quantity: Number(it.quantity),
      materialUnitRate: Number(it.materialUnitRate),
      laborUnitRate: Number(it.laborUnitRate),
      equipmentUnitRate: Number(it.equipmentUnitRate),
      equipmentTotal: Number(it.equipmentTotal),
      totalCost: Number(it.totalCost),
    })),
    {
      mobilizationTotal,
      ohpPercent: Number(header.ohpPercent),
      contingencyPercent: Number(header.contingencyPercent),
      ppnPercent: Number(header.ppnPercent),
    }
  );

  const updatedHeader = await tx.boqHeader.update({
    where: { id: boqHeaderId },
    data: {
      regionId: activeRegion.id,
      subtotalDirect,
      mobilizationTotal,
      grandTotal,
      directCostTotal: rabSummary.directCostTotal,
      indirectCostTotal: rabSummary.indirectCostTotal,
      equipmentTotal: rabSummary.equipmentTotal,
      grandTotalWithTax: rabSummary.grandTotalWithTax,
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

  return { updatedHeader, updatedAutoItemsCount, preservedOverrideItemsCount };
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
  const { updatedHeader } = await recalculateBoqHeaderInTx(tx, boqHeaderId, {
    switchedTargetRegion,
  });
  return updatedHeader;
}

/**
 * Re-indexes unapproved BoQ headers (`DRAFT` / `AI_AUDITED`) bound to `updatedRegion` after a BPS IKK sync.
 * Recalculates baseline `defaultMaterialRate` on `DRAFT` / `NOT_STARTED` / `REVISION_REQUESTED` sections
 * while preserving manual engineer unit-rate overrides (`isManuallyEdited = true`).
 */
export async function syncBoqRatesForBpsRegionInTx(
  tx: Prisma.TransactionClient,
  updatedRegion: Region
): Promise<{
  affectedBoqCount: number;
  updatedAutoItemsCount: number;
  preservedOverrideItemsCount: number;
}> {
  const headers = await tx.boqHeader.findMany({
    where: {
      regionId: updatedRegion.id,
      status: { in: ['DRAFT', 'AI_AUDITED'] },
    },
    select: { id: true },
  });

  let updatedAutoItemsCount = 0;
  let preservedOverrideItemsCount = 0;

  for (const h of headers) {
    const res = await recalculateBoqHeaderInTx(tx, h.id, { bpsSyncedRegion: updatedRegion });
    updatedAutoItemsCount += res.updatedAutoItemsCount;
    preservedOverrideItemsCount += res.preservedOverrideItemsCount;
  }

  return {
    affectedBoqCount: headers.length,
    updatedAutoItemsCount,
    preservedOverrideItemsCount,
  };
}

/**
 * Captures an immutable JSONB snapshot of a division section's items for revision diffing.
 */
export async function createBoqRevisionSnapshotInTx(
  tx: Prisma.TransactionClient,
  params: {
    boqId: string;
    sectionId: string;
    division: BoqDivision;
    createdById: string;
    labelPrefix: string;
    reviewNotes?: string | null;
  }
) {
  const [items, lastSnapshot] = await Promise.all([
    tx.boqItem.findMany({
      where: { sectionId: params.sectionId },
      orderBy: [{ lineNo: 'asc' }, { itemName: 'asc' }],
    }),
    tx.boqRevisionSnapshot.findFirst({
      where: { boqId: params.boqId, sectionId: params.sectionId },
      orderBy: { revisionNumber: 'desc' },
      select: { revisionNumber: true, totalAfter: true },
    }),
  ]);

  const revisionNumber = lastSnapshot ? lastSnapshot.revisionNumber + 1 : 0;
  const totalAfter = items.reduce((sum, it) => sum + Math.round(Number(it.totalCost)), 0);
  const totalBefore = lastSnapshot ? Number(lastSnapshot.totalAfter) : totalAfter;

  return tx.boqRevisionSnapshot.create({
    data: {
      boqId: params.boqId,
      sectionId: params.sectionId,
      division: params.division,
      revisionNumber,
      label: `Rev.${revisionNumber} (${params.labelPrefix})`,
      snapshotItems: items.map((it) => ({
        id: it.id,
        lineNo: it.lineNo,
        itemName: it.itemName,
        unit: it.unit,
        quantity: Number(it.quantity),
        materialUnitRate: Number(it.materialUnitRate),
        laborUnitRate: Number(it.laborUnitRate),
        equipmentUnitRate: Number(it.equipmentUnitRate),
        unitRateApplied: Number(it.unitRateApplied),
        totalCost: Number(it.totalCost),
      })),
      totalBefore,
      totalAfter,
      reviewNotes: params.reviewNotes ?? null,
      createdById: params.createdById,
    },
  });
}
