import type { Prisma, Region } from '@prisma/client';
import { calculateBoqItemPrice, calculateBoqTotals } from './boqPricing';

export async function recomputeBoqTotalsInTx(
  tx: Prisma.TransactionClient,
  boqHeaderId: string,
  region: Region
) {
  const items = await tx.boqItem.findMany({
    where: { boqHeaderId },
    include: { catalog: true },
  });

  const regionParams = {
    laborIndex: Number(region.laborIndex),
    materialIndex: Number(region.materialIndex),
    mobilizationCostPerTon: Number(region.mobilizationCostPerTon),
  };

  for (const item of items) {
    if (!item.catalog) continue;
    const calc = calculateBoqItemPrice(
      {
        baseMaterialRate: Number(item.catalog.baseMaterialRate),
        baseLaborRate: Number(item.catalog.baseLaborRate),
        baseEquipmentRate: Number(item.catalog.baseEquipmentRate),
        weightKgPerUnit: Number(item.catalog.weightKgPerUnit),
      },
      regionParams,
      Number(item.quantity)
    );

    await tx.boqItem.update({
      where: { id: item.id },
      data: {
        unitRateApplied: calc.unitRateApplied,
        totalCost: calc.totalCost,
      },
    });
  }

  const totals = calculateBoqTotals(
    items
      .filter((i) => i.catalog !== null)
      .map((i) => ({
        quantity: Number(i.quantity),
        catalog: {
          baseMaterialRate: Number(i.catalog!.baseMaterialRate),
          baseLaborRate: Number(i.catalog!.baseLaborRate),
          baseEquipmentRate: Number(i.catalog!.baseEquipmentRate),
          weightKgPerUnit: Number(i.catalog!.weightKgPerUnit),
        },
      })),
    regionParams
  );

  return tx.boqHeader.update({
    where: { id: boqHeaderId },
    data: {
      regionId: region.id,
      subtotalDirect: totals.subtotalDirect,
      mobilizationTotal: totals.mobilizationTotal,
      grandTotal: totals.grandTotal,
    },
    include: {
      region: true,
      items: { include: { catalog: true }, orderBy: { itemName: 'asc' } },
    },
  });
}
