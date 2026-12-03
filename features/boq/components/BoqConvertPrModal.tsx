'use client';

import React, { useMemo, useState } from 'react';
import { ShoppingCart, X } from 'lucide-react';
import { Alert, Button, Card, Input } from '@/components/ui';
import { formatIdr } from '@/lib/format';
import type { BoqRecord } from '../types';

interface BoqConvertPrModalProps {
  boq: BoqRecord;
  isOpen: boolean;
  onClose: () => void;
  onConverted: (prNumber: string) => Promise<void>;
}

export function BoqConvertPrModal({
  boq,
  isOpen,
  onClose,
  onConverted,
}: BoqConvertPrModalProps) {
  const eligibleItems = useMemo(
    () => boq.items.filter((it) => it.quantity - it.procuredQuantity > 1e-6),
    [boq.items]
  );

  const [prTitle, setPrTitle] = useState(`MTO PR: ${boq.title}`);
  const [selectedQtyById, setSelectedQtyById] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const it of boq.items) {
      const rem = Number((it.quantity - it.procuredQuantity).toFixed(3));
      if (rem > 0) initial[it.id] = String(rem);
    }
    return initial;
  });
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const selectedPayload = eligibleItems
    .filter((it) => checkedIds[it.id])
    .map((it) => ({
      boqItemId: it.id,
      requestedQty: Number(selectedQtyById[it.id] ?? 0),
      unitRateApplied: it.unitRateApplied,
    }));

  const estimatedTotal = selectedPayload.reduce(
    (sum, it) => sum + Math.round((Number.isFinite(it.requestedQty) ? it.requestedQty : 0) * it.unitRateApplied),
    0
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPayload.length === 0) {
      setErrorMsg('Pilih minimal 1 item MTO untuk dikonversi ke Purchase Request.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/boq/${boq.id}/convert-pr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title: prTitle.trim() || undefined,
          items: selectedPayload.map((it) => ({
            boqItemId: it.boqItemId,
            requestedQty: it.requestedQty,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal mengonversi MTO ke Purchase Request.');
        return;
      }
      await onConverted(data.purchaseRequest.prNumber);
      onClose();
    } catch {
      setErrorMsg('Network error saat membuat MTO Purchase Request.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="boq-mto-pr-title"
    >
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--ssa-border)] pb-3">
          <div className="flex items-center gap-2.5">
            <ShoppingCart size={20} className="text-[var(--ssa-orange-text)]" aria-hidden="true" />
            <div>
              <h2 id="boq-mto-pr-title" className="text-base font-bold text-[var(--ssa-ink)]">
                Partial MTO-to-PR Budget Control
              </h2>
              <p className="text-xs text-[var(--ssa-ink-muted)]">
                Tarik sebagian atau seluruh sisa volume item BoQ menjadi Purchase Request tanpa melebihi pagu volume.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal MTO PR"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[var(--ssa-ink-muted)] hover:bg-[var(--ssa-canvas)] cursor-pointer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="mto-pr-title-input"
              className="block text-xs font-mono uppercase text-[var(--ssa-ink-muted)] mb-1"
            >
              Judul Purchase Request
            </label>
            <Input
              id="mto-pr-title-input"
              type="text"
              value={prTitle}
              onChange={(e) => setPrTitle(e.target.value)}
              required
            />
          </div>

          {eligibleItems.length === 0 ? (
            <div className="p-6 text-center text-sm text-[var(--ssa-ink-muted)] border border-dashed border-[var(--ssa-border)] rounded-xl">
              Seluruh item BoQ pada paket ini sudah 100% dikonversi ke Purchase Request.
            </div>
          ) : (
            <div className="border border-[var(--ssa-border)] rounded-lg overflow-x-auto max-h-72">
              <table className="w-full text-xs">
                <thead className="bg-[var(--ssa-amber-soft)] font-mono uppercase text-[var(--ssa-ink)]">
                  <tr>
                    <th className="px-3 py-2 text-center w-10">Pilih</th>
                    <th className="px-3 py-2 text-left">Item Pekerjaan</th>
                    <th className="px-3 py-2 text-right">Sisa / Total</th>
                    <th className="px-3 py-2 text-right w-32">Qty PR</th>
                    <th className="px-3 py-2 text-right">Estimasi (Rp)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ssa-border)]">
                  {eligibleItems.map((it) => {
                    const remaining = Number((it.quantity - it.procuredQuantity).toFixed(3));
                    const reqQty = Number(selectedQtyById[it.id] ?? 0);
                    const est = Math.round((Number.isFinite(reqQty) ? reqQty : 0) * it.unitRateApplied);
                    return (
                      <tr key={it.id}>
                        <td className="px-3 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={Boolean(checkedIds[it.id])}
                            onChange={(e) =>
                              setCheckedIds((prev) => ({ ...prev, [it.id]: e.target.checked }))
                            }
                            aria-label={`Pilih ${it.itemName}`}
                            className="w-4 h-4 cursor-pointer"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <span className="font-semibold text-[var(--ssa-ink)]">{it.itemName}</span>
                          <span className="block font-mono text-[11px] text-[var(--ssa-ink-muted)]">
                            Satuan: {it.unit} · Rate: {formatIdr(it.unitRateApplied)}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {remaining.toLocaleString('id-ID')} / {it.quantity.toLocaleString('id-ID')}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Input
                            type="number"
                            step="any"
                            min="0.01"
                            max={remaining}
                            value={selectedQtyById[it.id] ?? ''}
                            onChange={(e) =>
                              setSelectedQtyById((prev) => ({ ...prev, [it.id]: e.target.value }))
                            }
                            aria-label={`Qty PR untuk ${it.itemName}`}
                            className="font-mono tabular-nums text-right"
                          />
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                          {formatIdr(est)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[var(--ssa-border)]">
            <div className="text-sm font-mono tabular-nums">
              <span className="text-[var(--ssa-ink-muted)]">Estimasi Nilai PR Terpilih: </span>
              <span className="font-bold text-[var(--ssa-ink)]">{formatIdr(estimatedTotal)}</span>
            </div>
            <div className="flex items-center gap-3">
              <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
                Batal
              </Button>
              <Button
                type="submit"
                variant="accent"
                disabled={eligibleItems.length === 0 || selectedPayload.length === 0 || busy}
                loading={busy}
              >
                <span>Buat Partial MTO PR ({selectedPayload.length} Item)</span>
              </Button>
            </div>
          </div>
        </form>
      </Card>
    </div>
  );
}
