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
  equipmentUnitRate?: number | string;
  division?: string;
  isManuallyEdited?: boolean;
  catalog?: CatalogRates | null;
}

export interface CalculatedBoqItem {
  materialUnitRate: number;
  laborUnitRate: number;
  equipmentUnitRate: number;
  unitRateApplied: number;
  subtotalMaterial: number;
  subtotalLabor: number;
  equipmentTotal: number;
  totalCost: number;
  weightTon: number;
}

export interface BoqTotals {
  subtotalDirect: number;
  subtotalMaterial: number;
  subtotalLabor: number;
  subtotalEquipment: number;
  totalWeightTon: number;
  mobilizationTotal: number;
  grandTotal: number;
}

export interface BoqRabSummary {
  directCostTotal: number;
  indirectCostTotal: number;
  equipmentTotal: number;
  subtotalMaterial: number;
  subtotalLabor: number;
  mobilizationTotal: number;
  subtotalBeforeOverhead: number;
  ohpPercent: number;
  ohpAmount: number;
  contingencyPercent: number;
  contingencyAmount: number;
  dppTotal: number;
  ppnPercent: number;
  ppnAmount: number;
  grandTotalWithTax: number;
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
 * unitRateApplied = materialUnitRate + laborUnitRate + equipmentUnitRate
 * totalCost = Math.round(quantity * unitRateApplied)
 */
export function calculateBoqItemLine(
  quantity: number | string,
  materialUnitRate: number | string,
  laborUnitRate: number | string,
  weightKgPerUnit: number | string = 0,
  equipmentUnitRate: number | string = 0
): CalculatedBoqItem {
  const qty = Number(quantity) || 0;
  const matRate = Math.round(Number(materialUnitRate) || 0);
  const labRate = Math.round(Number(laborUnitRate) || 0);
  const eqRate = Math.round(Number(equipmentUnitRate) || 0);
  const unitRateApplied = matRate + labRate + eqRate;
  const totalCost = Math.round(qty * unitRateApplied);
  const subtotalMaterial = Math.round(qty * matRate);
  const equipmentTotal = Math.round(qty * eqRate);
  const subtotalLabor = totalCost - subtotalMaterial - equipmentTotal;
  const weightTon = (qty * (Number(weightKgPerUnit) || 0)) / 1000;

  return {
    materialUnitRate: matRate,
    laborUnitRate: labRate,
    equipmentUnitRate: eqRate,
    unitRateApplied,
    subtotalMaterial,
    subtotalLabor,
    equipmentTotal,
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
  let subtotalEquipment = 0;
  let totalWeightTon = 0;

  for (const item of items) {
    let matRate = Number(item.materialUnitRate) || 0;
    let labRate = Number(item.laborUnitRate) || 0;
    let eqRate = Number(item.equipmentUnitRate) || 0;

    if (!item.isManuallyEdited && item.catalog) {
      const defaults = calculateRegionalUnitRates(item.catalog, region);
      matRate = defaults.defaultMaterialRate;
      labRate = defaults.defaultLaborRate;
      if (item.catalog.baseEquipmentRate !== undefined) {
        eqRate = Math.round(Number(item.catalog.baseEquipmentRate) || 0);
      }
    }

    const weightKg = item.catalog ? Number(item.catalog.weightKgPerUnit) : 0;
    const calc = calculateBoqItemLine(item.quantity, matRate, labRate, weightKg, eqRate);

    subtotalDirect += calc.totalCost;
    subtotalMaterial += calc.subtotalMaterial;
    subtotalLabor += calc.subtotalLabor;
    subtotalEquipment += calc.equipmentTotal;
    totalWeightTon += calc.weightTon;
  }

  const mobilizationTotal = Math.round(totalWeightTon * mobCostPerTon);
  const grandTotal = subtotalDirect + mobilizationTotal;

  return {
    subtotalDirect,
    subtotalMaterial,
    subtotalLabor,
    subtotalEquipment,
    totalWeightTon: Number(totalWeightTon.toFixed(3)),
    mobilizationTotal,
    grandTotal,
  };
}

/**
 * Computes full EPC Grade 7 RAB recapitulation:
 * Direct Cost (Div I-III), Indirect/Prelim & HSE (Div IV + Mobilization),
 * Equipment breakdown, OHP %, Contingency %, and PPN %.
 */
export function calculateBoqRabSummary(
  items: Array<{
    division?: string;
    quantity: number | string;
    materialUnitRate: number | string;
    laborUnitRate: number | string;
    equipmentUnitRate?: number | string;
    totalCost?: number | string;
    equipmentTotal?: number | string;
  }>,
  options: {
    mobilizationTotal: number | string;
    ohpPercent?: number | string;
    contingencyPercent?: number | string;
    ppnPercent?: number | string;
  }
): BoqRabSummary {
  let directCostTotal = 0;
  let indirectItemsTotal = 0;
  let equipmentTotal = 0;
  let subtotalMaterial = 0;
  let subtotalLabor = 0;

  for (const item of items) {
    const qty = Number(item.quantity) || 0;
    const matRate = Math.round(Number(item.materialUnitRate) || 0);
    const labRate = Math.round(Number(item.laborUnitRate) || 0);
    const eqRate = Math.round(Number(item.equipmentUnitRate) || 0);
    const lineTotal =
      item.totalCost !== undefined
        ? Math.round(Number(item.totalCost) || 0)
        : Math.round(qty * (matRate + labRate + eqRate));
    const lineEq =
      item.equipmentTotal !== undefined
        ? Math.round(Number(item.equipmentTotal) || 0)
        : Math.round(qty * eqRate);
    const lineMat = Math.round(qty * matRate);
    const lineLab = lineTotal - lineMat - lineEq;

    subtotalMaterial += lineMat;
    subtotalLabor += lineLab;
    equipmentTotal += lineEq;

    if (item.division === 'HSE_PRELIMINARIES') {
      indirectItemsTotal += lineTotal;
    } else {
      directCostTotal += lineTotal;
    }
  }

  const mobilizationTotal = Math.round(Number(options.mobilizationTotal) || 0);
  const indirectCostTotal = indirectItemsTotal + mobilizationTotal;
  const subtotalBeforeOverhead = directCostTotal + indirectCostTotal;

  const ohpPercent = Number(options.ohpPercent ?? 10);
  const contingencyPercent = Number(options.contingencyPercent ?? 5);
  const ppnPercent = Number(options.ppnPercent ?? 11);

  const ohpAmount = Math.round(subtotalBeforeOverhead * (ohpPercent / 100));
  const contingencyAmount = Math.round(subtotalBeforeOverhead * (contingencyPercent / 100));
  const dppTotal = subtotalBeforeOverhead + ohpAmount + contingencyAmount;
  const ppnAmount = Math.round(dppTotal * (ppnPercent / 100));
  const grandTotalWithTax = dppTotal + ppnAmount;

  return {
    directCostTotal,
    indirectCostTotal,
    equipmentTotal,
    subtotalMaterial,
    subtotalLabor,
    mobilizationTotal,
    subtotalBeforeOverhead,
    ohpPercent,
    ohpAmount,
    contingencyPercent,
    contingencyAmount,
    dppTotal,
    ppnPercent,
    ppnAmount,
    grandTotalWithTax,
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
