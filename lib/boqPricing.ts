export interface CatalogRates {
  baseMaterialRate: number | string;
  baseLaborRate: number | string;
  baseEquipmentRate?: number | string;
  weightKgPerUnit: number | string;
}

export interface RegionPricingParams {
  laborIndex: number | string;
  materialIndex: number | string;
  mobilizationCostPerTon: number | string;
}

export interface BoqItemPricingInput {
  quantity: number | string;
  materialUnitRate: number | string;
  laborUnitRate: number | string;
  isManuallyEdited?: boolean;
  catalog?: CatalogRates | null;
}

export interface CalculatedBoqItem {
  materialUnitRate: number;
  laborUnitRate: number;
  unitRateApplied: number;
  subtotalMaterial: number;
  subtotalLabor: number;
  totalCost: number;
  weightTon: number;
}

export interface BoqTotals {
  subtotalDirect: number;
  subtotalMaterial: number;
  subtotalLabor: number;
  totalWeightTon: number;
  mobilizationTotal: number;
  grandTotal: number;
}

export interface RegionComparison {
  targetGrandTotal: number;
  baseGrandTotal: number;
  directCostDelta: number;
  mobilizationDelta: number;
  grandTotalDelta: number;
  deltaPercent: number;
}

/**
 * Splits catalog base rates into regional Material (IKK BPS / HSPK) and Upah (UMP/UMK) estimates.
 */
export function calculateRegionalUnitRates(
  catalog: Pick<CatalogRates, 'baseMaterialRate' | 'baseLaborRate'>,
  region: Pick<RegionPricingParams, 'materialIndex' | 'laborIndex'>
): { defaultMaterialRate: number; defaultLaborRate: number } {
  const matIdx = Number(region.materialIndex) || 1.0;
  const labIdx = Number(region.laborIndex) || 1.0;

  return {
    defaultMaterialRate: Math.round((Number(catalog.baseMaterialRate) || 0) * matIdx),
    defaultLaborRate: Math.round((Number(catalog.baseLaborRate) || 0) * labIdx),
  };
}

/**
 * Deterministic line calculation:
 * unitRateApplied = materialUnitRate + laborUnitRate
 * totalCost = Math.round(quantity * (materialUnitRate + laborUnitRate))
 */
export function calculateBoqItemLine(
  quantity: number | string,
  materialUnitRate: number | string,
  laborUnitRate: number | string,
  weightKgPerUnit: number | string = 0
): CalculatedBoqItem {
  const qty = Number(quantity) || 0;
  const matRate = Math.round(Number(materialUnitRate) || 0);
  const labRate = Math.round(Number(laborUnitRate) || 0);
  const unitRateApplied = matRate + labRate;
  const totalCost = Math.round(qty * unitRateApplied);
  const subtotalMaterial = Math.round(qty * matRate);
  const subtotalLabor = totalCost - subtotalMaterial;
  const weightTon = (qty * (Number(weightKgPerUnit) || 0)) / 1000;

  return {
    materialUnitRate: matRate,
    laborUnitRate: labRate,
    unitRateApplied,
    subtotalMaterial,
    subtotalLabor,
    totalCost,
    weightTon,
  };
}

/**
 * Computes BoQ totals for a given region while honoring engineer HITL manual overrides.
 */
export function calculateBoqTotalsForRegion(
  items: BoqItemPricingInput[],
  region: RegionPricingParams
): BoqTotals {
  const mobCostPerTon = Number(region.mobilizationCostPerTon) || 0;

  let subtotalDirect = 0;
  let subtotalMaterial = 0;
  let subtotalLabor = 0;
  let totalWeightTon = 0;

  for (const item of items) {
    let matRate = Number(item.materialUnitRate) || 0;
    let labRate = Number(item.laborUnitRate) || 0;

    if (!item.isManuallyEdited && item.catalog) {
      const defaults = calculateRegionalUnitRates(item.catalog, region);
      matRate = defaults.defaultMaterialRate;
      labRate = defaults.defaultLaborRate;
    }

    const weightKg = item.catalog ? Number(item.catalog.weightKgPerUnit) : 0;
    const calc = calculateBoqItemLine(item.quantity, matRate, labRate, weightKg);

    subtotalDirect += calc.totalCost;
    subtotalMaterial += calc.subtotalMaterial;
    subtotalLabor += calc.subtotalLabor;
    totalWeightTon += calc.weightTon;
  }

  const mobilizationTotal = Math.round(totalWeightTon * mobCostPerTon);
  const grandTotal = subtotalDirect + mobilizationTotal;

  return {
    subtotalDirect,
    subtotalMaterial,
    subtotalLabor,
    totalWeightTon: Number(totalWeightTon.toFixed(3)),
    mobilizationTotal,
    grandTotal,
  };
}

/**
 * Compares financial impact of a target project site against the workshop base region.
 */
export function compareAgainstBaseRegion(
  items: BoqItemPricingInput[],
  targetRegion: RegionPricingParams,
  baseRegion: RegionPricingParams
): RegionComparison {
  const targetTotals = calculateBoqTotalsForRegion(items, targetRegion);
  const baseTotals = calculateBoqTotalsForRegion(items, baseRegion);

  const directCostDelta = targetTotals.subtotalDirect - baseTotals.subtotalDirect;
  const mobilizationDelta = targetTotals.mobilizationTotal - baseTotals.mobilizationTotal;
  const grandTotalDelta = targetTotals.grandTotal - baseTotals.grandTotal;

  const deltaPercent =
    baseTotals.grandTotal > 0
      ? Number(((grandTotalDelta / baseTotals.grandTotal) * 100).toFixed(2))
      : 0;

  return {
    targetGrandTotal: targetTotals.grandTotal,
    baseGrandTotal: baseTotals.grandTotal,
    directCostDelta,
    mobilizationDelta,
    grandTotalDelta,
    deltaPercent,
  };
}
