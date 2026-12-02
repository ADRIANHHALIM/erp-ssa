'use client';

import React from 'react';
import { BookOpen, MapPin, RefreshCw, Scale, Truck, X } from 'lucide-react';
import { Badge, Button, Card, StatCard } from '@/components/ui';
import {
  formatIdr,
  formatSyncTimestamp,
  formatTon,
  getBpsSyncSourceMeta,
} from '@/lib/format';
import { BOQ_STATUS_VARIANT, type BoqRecord, type BpsSyncBannerState } from '../types';

interface RegionOption {
  id: string;
  code: string;
  materialIndex: number | string;
  laborIndex: number | string;
}

interface RegionalBpsBarProps {
  activeBoq: BoqRecord;
  regions: RegionOption[];
  isReviewer: boolean;
  canSwitchRegion: boolean;
  busyAction: string | null;
  bpsSyncResult: BpsSyncBannerState | null;
  onDismissSyncResult: () => void;
  onSyncBps: () => void;
  onSwitchRegion: (regionId: string) => void;
}

export function RegionalBpsBar({
  activeBoq,
  regions,
  isReviewer,
  canSwitchRegion,
  busyAction,
  bpsSyncResult,
  onDismissSyncResult,
  onSyncBps,
  onSwitchRegion,
}: RegionalBpsBarProps) {
  const syncMeta = getBpsSyncSourceMeta(activeBoq.region.syncSource);

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-[var(--ssa-border)]">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-base font-bold text-[var(--ssa-ink)]">{activeBoq.title}</h3>
            <Badge variant={BOQ_STATUS_VARIANT[activeBoq.status]}>{activeBoq.status}</Badge>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[var(--ssa-amber-soft)] border border-[var(--ssa-amber-border)] text-xs text-[var(--ssa-ink)]">
            <BookOpen
              size={14}
              className="text-[var(--ssa-orange-text)] shrink-0"
              aria-hidden="true"
            />
            <span>
              <strong className="font-mono">Price Source Ref:</strong>{' '}
              {activeBoq.region.priceSourceRef} (Material{' '}
              {activeBoq.region.materialIndex.toFixed(2)}x · Upah{' '}
              {activeBoq.region.laborIndex.toFixed(2)}x)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--ssa-border)] bg-[var(--ssa-surface)] font-mono tabular-nums text-[var(--ssa-ink)]">
              IKK BPS:{' '}
              <strong>
                {activeBoq.region.ikkValue !== null && activeBoq.region.ikkValue !== undefined
                  ? Number(activeBoq.region.ikkValue).toFixed(2)
                  : 'N/A'}
              </strong>
            </span>
            <span
              className={`inline-flex items-center px-2.5 py-1 rounded border font-mono font-semibold ${syncMeta.badgeClass}`}
            >
              {syncMeta.label}
            </span>
            <span className="font-mono text-[11px] text-[var(--ssa-ink-muted)] tabular-nums">
              Last sync: {formatSyncTimestamp(activeBoq.region.lastSyncedAt)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-stretch gap-2">
          {isReviewer && (
            <Button
              variant="primary"
              disabled={busyAction !== null}
              onClick={onSyncBps}
              className="text-xs"
            >
              <RefreshCw
                size={14}
                aria-hidden="true"
                className={busyAction === 'sync-bps' ? 'motion-safe:animate-spin' : ''}
              />
              <span>{busyAction === 'sync-bps' ? 'Syncing IKK BPS...' : 'Sync IKK BPS'}</span>
            </Button>
          )}

          {regions.map((reg) => {
            const selected = reg.id === activeBoq.regionId;
            return (
              <button
                key={reg.id}
                type="button"
                disabled={!canSwitchRegion || busyAction !== null}
                onClick={() => onSwitchRegion(reg.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-80 ${
                  selected
                    ? 'bg-[var(--ssa-amber)] text-[var(--ssa-ink)] border-[var(--ssa-orange)] shadow-[inset_0_-3px_0_0_var(--ssa-amber)]'
                    : 'bg-[var(--ssa-surface)] text-[var(--ssa-ink)] border-[var(--ssa-border)] hover:border-[var(--ssa-amber)] hover:bg-[var(--ssa-amber-soft)]'
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-mono font-semibold">
                  <MapPin
                    size={13}
                    aria-hidden="true"
                    className={
                      selected ? 'text-[var(--ssa-amber)]' : 'text-[var(--ssa-orange-text)]'
                    }
                  />
                  {reg.code}
                </span>
                <span
                  className={`block text-[11px] tabular-nums mt-0.5 ${
                    selected ? 'text-[var(--ssa-ink)]' : 'text-[var(--ssa-ink-muted)]'
                  }`}
                >
                  Mat {Number(reg.materialIndex).toFixed(2)}x · Upah{' '}
                  {Number(reg.laborIndex).toFixed(2)}x
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div role="status" aria-live="polite" aria-atomic="true">
        {bpsSyncResult && (
          <div className="rounded-lg border border-[var(--ssa-amber-border)] bg-[var(--ssa-amber-soft)] p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded border ${getBpsSyncSourceMeta(bpsSyncResult.source).badgeClass}`}
                  >
                    {bpsSyncResult.source === 'BPS_LIVE_API'
                      ? 'BPS Live API'
                      : 'BPS Snapshot Fallback'}
                  </span>
                  <span className="text-xs font-mono font-semibold text-[var(--ssa-ink)] tabular-nums">
                    Reference Year: {bpsSyncResult.referenceYear}
                  </span>
                  <span className="text-[11px] font-mono text-[var(--ssa-ink-muted)] tabular-nums">
                    Synced: {formatSyncTimestamp(bpsSyncResult.syncedAt)}
                  </span>
                </div>
                {bpsSyncResult.fallbackReason && (
                  <p className="text-xs text-[var(--ssa-ink-muted)]">
                    Fallback notice: {bpsSyncResult.fallbackReason}
                  </p>
                )}
                <p className="text-xs font-medium text-[var(--ssa-ink)] tabular-nums">
                  Updated {bpsSyncResult.updatedAutoItemsCount} regional material line item(s)
                  across {bpsSyncResult.affectedBoqCount} draft BoQ(s); preserved{' '}
                  {bpsSyncResult.preservedOverrideItemsCount} manual engineer HITL override(s).
                </p>
              </div>

              <button
                type="button"
                onClick={onDismissSyncResult}
                aria-label="Close BPS sync report"
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface)] text-[var(--ssa-ink)] hover:border-[var(--ssa-amber)] cursor-pointer"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {bpsSyncResult.updates.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {bpsSyncResult.updates.map((upd) => (
                  <div
                    key={upd.code}
                    className="rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface)] px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[var(--ssa-ink)]">{upd.code}</span>
                      <span className="font-mono text-[11px] text-[var(--ssa-ink-muted)] tabular-nums">
                        IKK {upd.ikkValue.toFixed(2)}
                      </span>
                    </div>
                    <div className="mt-1 font-mono tabular-nums text-[var(--ssa-ink)] flex items-center justify-between gap-2">
                      <span>
                        {upd.previousMaterialIndex.toFixed(4)}x &rarr;{' '}
                        <strong>{upd.newMaterialIndex.toFixed(4)}x</strong>
                      </span>
                      <span
                        className={`font-semibold ${
                          upd.deltaPercent > 0
                            ? 'text-[var(--ssa-warning)]'
                            : upd.deltaPercent < 0
                            ? 'text-[#166534]'
                            : 'text-[var(--ssa-ink-muted)]'
                        }`}
                      >
                        {upd.deltaPercent > 0 ? `+${upd.deltaPercent}%` : `${upd.deltaPercent}%`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          title="Subtotal Pekerjaan (4 Divisi)"
          value={formatIdr(activeBoq.subtotalDirect)}
          caption={`${activeBoq.items.length} total lines across ${activeBoq.totalSectionsCount} divisions`}
        />

        <StatCard
          title="Total Structural Tonnage"
          icon={<Scale size={14} aria-hidden="true" />}
          value={formatTon(activeBoq.totalWeightTon)}
          caption={`Rate: ${formatIdr(activeBoq.region.mobilizationCostPerTon)}/Ton`}
        />

        <StatCard
          title="Biaya Mobilisasi (Cikande)"
          icon={<Truck size={14} aria-hidden="true" />}
          value={formatIdr(activeBoq.mobilizationTotal)}
          caption={`Target: ${activeBoq.region.code}`}
        />

        <StatCard
          highlighted
          title="Grand Total RAB Master"
          value={formatIdr(activeBoq.grandTotal)}
          caption={
            activeBoq.comparison && (
              <span
                className={`font-mono font-semibold ${
                  activeBoq.comparison.grandTotalDelta > 0
                    ? 'text-[var(--ssa-warning)]'
                    : 'text-[#166534]'
                }`}
              >
                {activeBoq.comparison.grandTotalDelta === 0
                  ? 'Workshop Base (0.0%)'
                  : `${activeBoq.comparison.grandTotalDelta > 0 ? '+' : ''}${formatIdr(
                      activeBoq.comparison.grandTotalDelta
                    )} (${activeBoq.comparison.deltaPercent > 0 ? '+' : ''}${
                      activeBoq.comparison.deltaPercent
                    }%) vs Cikande`}
              </span>
            )
          }
        />
      </div>
    </Card>
  );
}
