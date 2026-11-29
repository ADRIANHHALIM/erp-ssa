import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { fetchBpsIkkIndices } from '@/lib/bpsClient';
import { syncBoqRatesForBpsRegionInTx } from '@/lib/boqService';

interface RegionSyncUpdateSummary {
  code: string;
  name: string;
  ikkValue: number;
  previousMaterialIndex: number;
  newMaterialIndex: number;
  deltaPercent: number;
}

function buildSyncedPriceSourceRef(
  source: 'BPS_LIVE_API' | 'BPS_SNAPSHOT_FALLBACK',
  referenceYear: string,
  ikkValue: number,
  existingRef: string
): string {
  const parts = existingRef.split('+').map((p) => p.trim());
  const maybeUmpPart = parts.find((p) => /\bUM[PK]\b/i.test(p)) ?? 'UMP/UMK';
  const ikkFormatted = ikkValue.toFixed(2);

  if (source === 'BPS_LIVE_API') {
    return `BPS Web API Live: IKK ${referenceYear} (${ikkFormatted}) + ${maybeUmpPart}`;
  }
  return `BPS IKK Snapshot (${referenceYear}: ${ikkFormatted}) + ${maybeUmpPart}`;
}

export async function POST() {
  const auth = await requireApiSession(['ESTIMATOR', 'HR_ADMIN', 'DIRECTOR']);
  if (auth.errorResponse) return auth.errorResponse;

  const existingRegions = await prisma.region.findMany({
    orderBy: { code: 'asc' },
  });

  if (existingRegions.length === 0) {
    return NextResponse.json(
      { error: 'No EPC regions configured in database.' },
      { status: 404 }
    );
  }

  const regionById = new Map(existingRegions.map((r) => [r.id, r]));
  const syncResult = await fetchBpsIkkIndices(
    existingRegions.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      bpsProvinceKeyword: r.bpsProvinceKeyword,
      materialIndex: Number(r.materialIndex),
    }))
  );

  const syncedAt = new Date();
  const updates: RegionSyncUpdateSummary[] = [];
  let affectedBoqCount = 0;
  let updatedAutoItemsCount = 0;
  let preservedOverrideItemsCount = 0;

  await prisma.$transaction(async (tx) => {
    for (const entry of syncResult.entries) {
      const prev = regionById.get(entry.regionId);
      if (!prev) continue;

      const previousMaterialIndex = Number(prev.materialIndex);
      const newMaterialIndex = entry.materialIndex;
      const deltaPercent =
        previousMaterialIndex > 0
          ? Number((((newMaterialIndex - previousMaterialIndex) / previousMaterialIndex) * 100).toFixed(2))
          : 0;

      const nextPriceSourceRef = buildSyncedPriceSourceRef(
        syncResult.source,
        syncResult.referenceYear,
        entry.ikkValue,
        prev.priceSourceRef
      );

      const updatedRegion = await tx.region.update({
        where: { id: prev.id },
        data: {
          ikkValue: entry.ikkValue,
          materialIndex: newMaterialIndex,
          syncSource: syncResult.source,
          lastSyncedAt: syncedAt,
          priceSourceRef: nextPriceSourceRef,
        },
      });

      const boqSyncStats = await syncBoqRatesForBpsRegionInTx(tx, updatedRegion);
      affectedBoqCount += boqSyncStats.affectedBoqCount;
      updatedAutoItemsCount += boqSyncStats.updatedAutoItemsCount;
      preservedOverrideItemsCount += boqSyncStats.preservedOverrideItemsCount;

      updates.push({
        code: updatedRegion.code,
        name: updatedRegion.name,
        ikkValue: entry.ikkValue,
        previousMaterialIndex,
        newMaterialIndex,
        deltaPercent,
      });
    }

    await tx.auditLog.create({
      data: {
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'REGIONS_SYNCED_BPS',
        entityType: 'Region',
        metadata: {
          source: syncResult.source,
          referenceYear: syncResult.referenceYear,
          fallbackReason: syncResult.fallbackReason ?? null,
          affectedBoqCount,
          updatedAutoItemsCount,
          preservedOverrideItemsCount,
          updates: updates.map((u) => ({ ...u })),
        },
      },
    });
  });

  return NextResponse.json({
    ok: true,
    source: syncResult.source,
    referenceYear: syncResult.referenceYear,
    ...(syncResult.fallbackReason ? { fallbackReason: syncResult.fallbackReason } : {}),
    syncedAt: syncedAt.toISOString(),
    affectedBoqCount,
    updatedAutoItemsCount,
    preservedOverrideItemsCount,
    updates,
  });
}
