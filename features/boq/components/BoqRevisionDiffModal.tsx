'use client';

import React, { useEffect, useState } from 'react';
import { History, X } from 'lucide-react';
import { Alert, Badge, Button, Card } from '@/components/ui';
import { BOQ_DIVISION_MAP } from '@/lib/businessModules';
import { formatIdr } from '@/lib/format';
import type {
  BoqRevisionSnapshotItem,
  BoqRevisionSnapshotRecord,
  BoqSectionRecord,
} from '../types';

interface BoqRevisionDiffModalProps {
  boqId: string;
  section: BoqSectionRecord;
  isOpen: boolean;
  onClose: () => void;
}

export function BoqRevisionDiffModal({
  boqId,
  section,
  isOpen,
  onClose,
}: BoqRevisionDiffModalProps) {
  const [snapshots, setSnapshots] = useState<BoqRevisionSnapshotRecord[]>([]);
  const [liveItems, setLiveItems] = useState<BoqRevisionSnapshotItem[]>([]);
  const [selectedSnapId, setSelectedSnapId] = useState<string>('');
  const [loadedKey, setLoadedKey] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const targetKey = `${boqId}:${section.id}`;
  const loading = isOpen && loadedKey !== targetKey;

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetch(`/api/boq/${boqId}/revisions?sectionId=${encodeURIComponent(section.id)}`, {
      credentials: 'include',
    })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (!ok) {
          setErrorMsg(data.error || 'Gagal memuat riwayat revisi.');
          return;
        }
        setErrorMsg(null);
        const list: BoqRevisionSnapshotRecord[] = data.snapshots ?? [];
        setSnapshots(list);
        setLiveItems(data.liveItems ?? []);
        if (list.length > 0) {
          setSelectedSnapId(list[list.length - 1].id);
        }
      })
      .catch(() => {
        if (!cancelled) setErrorMsg('Network error saat memuat riwayat revisi.');
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(targetKey);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, boqId, section.id, targetKey]);

  if (!isOpen) return null;

  const meta = BOQ_DIVISION_MAP[section.division];
  const selectedSnap = snapshots.find((s) => s.id === selectedSnapId) ?? null;

  const snapById = new Map((selectedSnap?.snapshotItems ?? []).map((it) => [it.id, it]));
  const liveById = new Map(liveItems.map((it) => [it.id, it]));
  const allIds = Array.from(new Set([...snapById.keys(), ...liveById.keys()]));

  const diffRows = allIds.map((itemId) => {
    const prev = snapById.get(itemId);
    const curr = liveById.get(itemId);
    const prevTotal = prev?.totalCost ?? 0;
    const currTotal = curr?.totalCost ?? 0;
    const delta = currTotal - prevTotal;
    const status: 'ADDED' | 'REMOVED' | 'CHANGED' | 'UNCHANGED' = !prev
      ? 'ADDED'
      : !curr
      ? 'REMOVED'
      : prev.quantity !== curr.quantity || prev.unitRateApplied !== curr.unitRateApplied
      ? 'CHANGED'
      : 'UNCHANGED';
    return {
      itemId,
      itemName: curr?.itemName ?? prev?.itemName ?? 'Item',
      unit: curr?.unit ?? prev?.unit ?? '',
      prevQty: prev?.quantity ?? 0,
      currQty: curr?.quantity ?? 0,
      prevRate: prev?.unitRateApplied ?? 0,
      currRate: curr?.unitRateApplied ?? 0,
      delta,
      status,
    };
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="boq-rev-diff-title"
    >
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--ssa-border)] pb-3">
          <div className="flex items-center gap-2.5">
            <History size={20} className="text-[var(--ssa-orange-text)]" aria-hidden="true" />
            <div>
              <h2 id="boq-rev-diff-title" className="text-base font-bold text-[var(--ssa-ink)]">
                Riwayat &amp; Diff Revisi : {meta.code} ({meta.shortLabel})
              </h2>
              <p className="text-xs text-[var(--ssa-ink-muted)]">
                Bandingkan snapshot revisi historis terhadap worksheet divisi aktif saat ini.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal Revision Diff"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[var(--ssa-ink-muted)] hover:bg-[var(--ssa-canvas)] cursor-pointer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

        {loading ? (
          <p className="text-sm text-[var(--ssa-ink-muted)] py-6 text-center">
            Memuat snapshot revisi...
          </p>
        ) : snapshots.length === 0 ? (
          <div className="p-6 text-center text-sm text-[var(--ssa-ink-muted)] border border-dashed border-[var(--ssa-border)] rounded-xl">
            Belum ada snapshot revisi tersimpan untuk divisi ini. Snapshot otomatis dibuat saat section disubmit atau diminta revisi.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {snapshots.map((snap) => (
                <button
                  key={snap.id}
                  type="button"
                  onClick={() => setSelectedSnapId(snap.id)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-mono font-semibold cursor-pointer ${
                    snap.id === selectedSnapId
                      ? 'bg-[var(--ssa-amber)] text-[var(--ssa-ink)] border-[var(--ssa-amber)]'
                      : 'bg-[var(--ssa-surface)] text-[var(--ssa-ink-muted)] border-[var(--ssa-border)] hover:text-[var(--ssa-ink)]'
                  }`}
                >
                  {snap.label} · {formatIdr(snap.totalAfter)}
                </button>
              ))}
            </div>

            {selectedSnap && (
              <div className="p-3 rounded-lg bg-[var(--ssa-canvas)] border border-[var(--ssa-border)] text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-[var(--ssa-ink)]">{selectedSnap.label}</span>
                  {selectedSnap.createdBy && (
                    <span className="text-[var(--ssa-ink-muted)]">
                      {' '}
                      oleh {selectedSnap.createdBy.fullName}
                    </span>
                  )}
                  {selectedSnap.reviewNotes && (
                    <p className="text-[var(--ssa-ink-muted)] mt-0.5">
                      Catatan: {selectedSnap.reviewNotes}
                    </p>
                  )}
                </div>
                <span className="font-mono tabular-nums font-semibold">
                  Delta vs Live:{' '}
                  {formatIdr(section.sectionTotal - selectedSnap.totalAfter)}
                </span>
              </div>
            )}

            <div className="border border-[var(--ssa-border)] rounded-lg overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[var(--ssa-amber-soft)] font-mono uppercase text-[var(--ssa-ink)]">
                  <tr>
                    <th className="px-3 py-2 text-left">Uraian Pekerjaan</th>
                    <th className="px-3 py-2 text-center">Status</th>
                    <th className="px-3 py-2 text-right">Vol (Snap → Live)</th>
                    <th className="px-3 py-2 text-right">Rate (Snap → Live)</th>
                    <th className="px-3 py-2 text-right">Delta (Rp)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ssa-border)]">
                  {diffRows.map((r) => (
                    <tr key={r.itemId}>
                      <td className="px-3 py-2 font-semibold text-[var(--ssa-ink)]">
                        {r.itemName} <span className="font-mono text-[var(--ssa-ink-muted)]">({r.unit})</span>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <Badge
                          variant={
                            r.status === 'ADDED'
                              ? 'success'
                              : r.status === 'REMOVED'
                              ? 'danger'
                              : r.status === 'CHANGED'
                              ? 'warning'
                              : 'neutral'
                          }
                        >
                          {r.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {r.prevQty} → {r.currQty}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatIdr(r.prevRate)} → {formatIdr(r.currRate)}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-mono tabular-nums font-semibold ${
                          r.delta > 0
                            ? 'text-[var(--ssa-danger)]'
                            : r.delta < 0
                            ? 'text-[#166534]'
                            : 'text-[var(--ssa-ink-muted)]'
                        }`}
                      >
                        {r.delta > 0 ? '+' : ''}
                        {formatIdr(r.delta)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-[var(--ssa-border)]">
          <Button type="button" variant="outline" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </Card>
    </div>
  );
}
