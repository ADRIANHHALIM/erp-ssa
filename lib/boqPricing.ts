export interface CatalogRates {
  baseMaterialRate: number | string;
  baseLaborRate: number | string;
  baseEquipmentRate: number | string;
  weightKgPerUnit: number | string;
}

export interface RegionPricingParams {
  laborIndex: number | string;
  materialIndex: number | string;
  mobilizationCostPerTon: number | string;
}

export interface BoqItemInput {
  quantity: number | string;
  catalog: CatalogRates;
}

export interface CalculatedBoqItem {
  unitRateApplied: number;
  totalCost: number;
  weightTon: number;
}

export interface BoqTotals {
  subtotalDirect: number;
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
 * Calculates line-level pricing for a single BoQ item using regional multipliers.
 * Formula: unitRate = (matRate * matIndex) + (laborRate * laborIndex) + equipRate
 */
export function calculateBoqItemPrice(
  catalog: CatalogRates,
  region: RegionPricingParams,
  quantity: number | string
): CalculatedBoqItem {
  const qty = Number(quantity) || 0;
  const matRate = Number(catalog.baseMaterialRate) || 0;
  const laborRate = Number(catalog.baseLaborRate) || 0;
  const equipRate = Number(catalog.baseEquipmentRate) || 0;
  const weightKg = Number(catalog.weightKgPerUnit) || 0;

  const matIndex = Number(region.materialIndex) || 1.0;
  const laborIndex = Number(region.laborIndex) || 1.0;

  const unitRateApplied = Math.round(
    matRate * matIndex + laborRate * laborIndex + equipRate
  );
  const totalCost = Math.round(qty * unitRateApplied);
  const weightTon = (qty * weightKg) / 1000;

  return {
    unitRateApplied,
    totalCost,
    weightTon,
  };
}

/**
 * Calculates header totals across an entire bill of quantities.
 */
export function calculateBoqTotals(
  items: BoqItemInput[],
  region: RegionPricingParams
): BoqTotals {
  const mobCostPerTon = Number(region.mobilizationCostPerTon) || 0;

  let subtotalDirect = 0;
  let totalWeightTon = 0;

  for (const item of items) {
    const calc = calculateBoqItemPrice(item.catalog, region, item.quantity);
    subtotalDirect += calc.totalCost;
    totalWeightTon += calc.weightTon;
  }

  const mobilizationTotal = Math.round(totalWeightTon * mobCostPerTon);
  const grandTotal = subtotalDirect + mobilizationTotal;

  return {
    subtotalDirect,
    totalWeightTon: Number(totalWeightTon.toFixed(3)),
    mobilizationTotal,
    grandTotal,
  };
}

/**
 * Compares financial impact of a target project site against the workshop base region.
 */
export function compareAgainstBaseRegion(
  items: BoqItemInput[],
  targetRegion: RegionPricingParams,
  baseRegion: RegionPricingParams
): RegionComparison {
  const targetTotals = calculateBoqTotals(items, targetRegion);
  const baseTotals = calculateBoqTotals(items, baseRegion);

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
