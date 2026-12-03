import type { Prisma } from '@prisma/client';
import { BOQ_DIVISIONS } from './businessModules';
import { calculateBoqRabSummary, compareAgainstBaseRegion } from './boqPricing';

export const BOQ_FULL_INCLUDE = {
  region: true,
  project: {
    select: { id: true, code: true, name: true, clientName: true, siteAddress: true },
  },
  createdBy: {
    select: { id: true, fullName: true, role: true },
  },
  approvedBy: {
    select: { id: true, fullName: true, role: true },
  },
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
} satisfies Prisma.BoqHeaderInclude;

export type BoqWithRelations = Prisma.BoqHeaderGetPayload<{
  include: typeof BOQ_FULL_INCLUDE;
}>;

export type RegionLike = {
  laborIndex: Prisma.Decimal | number | string;
  materialIndex: Prisma.Decimal | number | string;
  mobilizationCostPerTon: Prisma.Decimal | number | string;
  ikkValue?: Prisma.Decimal | number | string | null;
  lastSyncedAt?: Date | string | null;
};

export function serializeRegion<T extends RegionLike>(region: T) {
  return {
    ...region,
    laborIndex: Number(region.laborIndex),
    materialIndex: Number(region.materialIndex),
    mobilizationCostPerTon: Number(region.mobilizationCostPerTon),
    ikkValue:
      region.ikkValue !== null && region.ikkValue !== undefined
        ? Number(region.ikkValue)
        : null,
    lastSyncedAt:
      region.lastSyncedAt instanceof Date
        ? region.lastSyncedAt.toISOString()
        : (region.lastSyncedAt ?? null),
  };
}

function serializeBoqItem(it: BoqWithRelations['items'][number]) {
  return {
    ...it,
    quantity: Number(it.quantity),
    materialUnitRate: Number(it.materialUnitRate),
    laborUnitRate: Number(it.laborUnitRate),
    equipmentUnitRate: Number(it.equipmentUnitRate),
    equipmentTotal: Number(it.equipmentTotal),
    defaultMaterialRate: Number(it.defaultMaterialRate),
    defaultLaborRate: Number(it.defaultLaborRate),
    unitRateApplied: Number(it.unitRateApplied),
    totalCost: Number(it.totalCost),
    procuredQuantity: Number(it.procuredQuantity),
    weightTon: it.catalog
      ? Number(((Number(it.quantity) * Number(it.catalog.weightKgPerUnit)) / 1000).toFixed(3))
      : 0,
    catalog: it.catalog
      ? {
          ...it.catalog,
          baseMaterialRate: Number(it.catalog.baseMaterialRate),
          baseLaborRate: Number(it.catalog.baseLaborRate),
          baseEquipmentRate: Number(it.catalog.baseEquipmentRate),
          weightKgPerUnit: Number(it.catalog.weightKgPerUnit),
        }
      : null,
  };
}

export function serializeBoqHeader(boq: BoqWithRelations, baseRegion: RegionLike | null) {
  let totalWeightTon = 0;

  const itemsInput = boq.items.map((item) => {
    const weightKg = item.catalog ? Number(item.catalog.weightKgPerUnit) : 0;
    totalWeightTon += (Number(item.quantity) * weightKg) / 1000;
    return {
      quantity: Number(item.quantity),
      materialUnitRate: Number(item.materialUnitRate),
      laborUnitRate: Number(item.laborUnitRate),
      equipmentUnitRate: Number(item.equipmentUnitRate),
      isManuallyEdited: item.isManuallyEdited,
      catalog: item.catalog
        ? {
            baseMaterialRate: Number(item.catalog.baseMaterialRate),
            baseLaborRate: Number(item.catalog.baseLaborRate),
            baseEquipmentRate: Number(item.catalog.baseEquipmentRate),
            weightKgPerUnit: weightKg,
          }
        : null,
    };
  });

  const targetRegionParams = {
    laborIndex: Number(boq.region.laborIndex),
    materialIndex: Number(boq.region.materialIndex),
    mobilizationCostPerTon: Number(boq.region.mobilizationCostPerTon),
  };

  const comparison = baseRegion
    ? compareAgainstBaseRegion(itemsInput, targetRegionParams, {
        laborIndex: Number(baseRegion.laborIndex),
        materialIndex: Number(baseRegion.materialIndex),
        mobilizationCostPerTon: Number(baseRegion.mobilizationCostPerTon),
      })
    : null;

  const orderIndex = new Map(BOQ_DIVISIONS.map((d, i) => [d.division, i]));
  const orderedSections = [...boq.sections].sort(
    (a, b) => (orderIndex.get(a.division) ?? 99) - (orderIndex.get(b.division) ?? 99)
  );

  const approvedSectionsCount = orderedSections.filter((s) => s.status === 'APPROVED').length;
  const submittedSectionsCount = orderedSections.filter((s) => s.status === 'SUBMITTED').length;
  const totalSectionsCount = orderedSections.length;
  const readyForMerge = totalSectionsCount > 0 && approvedSectionsCount === totalSectionsCount;

  const sectionDivisionById = new Map(boq.sections.map((s) => [s.id, s.division]));
  const rabSummary = calculateBoqRabSummary(
    boq.items.map((it) => ({
      division: (it.sectionId ? sectionDivisionById.get(it.sectionId) : undefined) ?? it.catalog?.division,
      quantity: Number(it.quantity),
      materialUnitRate: Number(it.materialUnitRate),
      laborUnitRate: Number(it.laborUnitRate),
      equipmentUnitRate: Number(it.equipmentUnitRate),
      equipmentTotal: Number(it.equipmentTotal),
      totalCost: Number(it.totalCost),
    })),
    {
      mobilizationTotal: Number(boq.mobilizationTotal),
      ohpPercent: Number(boq.ohpPercent),
      contingencyPercent: Number(boq.contingencyPercent),
      ppnPercent: Number(boq.ppnPercent),
    }
  );

  return {
    ...boq,
    region: serializeRegion(boq.region),
    subtotalDirect: Number(boq.subtotalDirect),
    mobilizationTotal: Number(boq.mobilizationTotal),
    grandTotal: Number(boq.grandTotal),
    ohpPercent: Number(boq.ohpPercent),
    contingencyPercent: Number(boq.contingencyPercent),
    ppnPercent: Number(boq.ppnPercent),
    directCostTotal: Number(boq.directCostTotal),
    indirectCostTotal: Number(boq.indirectCostTotal),
    equipmentTotal: Number(boq.equipmentTotal),
    grandTotalWithTax: Number(boq.grandTotalWithTax),
    rabSummary,
    totalWeightTon: Number(totalWeightTon.toFixed(3)),
    comparison,
    approvedSectionsCount,
    submittedSectionsCount,
    totalSectionsCount,
    readyForMerge,
    sections: orderedSections.map((sec) => ({
      ...sec,
      subtotalMaterial: Number(sec.subtotalMaterial),
      subtotalLabor: Number(sec.subtotalLabor),
      sectionTotal: Number(sec.sectionTotal),
      items: sec.items.map(serializeBoqItem),
    })),
    items: boq.items.map(serializeBoqItem),
  };
}
