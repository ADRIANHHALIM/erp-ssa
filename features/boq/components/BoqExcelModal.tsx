'use client';

import React, { useState } from 'react';
import { Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import { Alert, Badge, Button, Card } from '@/components/ui';
import { BOQ_DIVISION_MAP } from '@/lib/businessModules';
import { formatIdr } from '@/lib/format';
import type { BoqSectionRecord } from '../types';

interface DryRunPreview {
  totalRows: number;
  validCount: number;
  errorCount: number;
  errors: Array<{ rowNumber: number; message: string }>;
  previewRows: Array<{
    rowNumber: number;
    catalogCode: string | null;
    itemName: string;
    unit: string;
    quantity: number;
    materialUnitRate: number;
    laborUnitRate: number;
    equipmentUnitRate: number;
    totalCost: number;
  }>;
}

interface BoqExcelModalProps {
  boqId: string;
  section: BoqSectionRecord;
  isOpen: boolean;
  onClose: () => void;
  onImported: () => Promise<void>;
}

export function BoqExcelModal({
  boqId,
  section,
  isOpen,
  onClose,
  onImported,
}: BoqExcelModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<DryRunPreview | null>(null);
  const [busy, setBusy] = useState<'dry-run' | 'commit' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const meta = BOQ_DIVISION_MAP[section.division];

  const runImport = async (dryRun: boolean) => {
    if (!file) {
      setErrorMsg('Pilih file .xlsx terlebih dahulu.');
      return;
    }
    setBusy(dryRun ? 'dry-run' : 'commit');
    setErrorMsg(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('sectionId', section.id);
      form.append('dryRun', String(dryRun));

      const res = await fetch(`/api/boq/${boqId}/excel/import`, {
        method: 'POST',
        credentials: 'include',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal memproses file Excel.');
        return;
      }

      if (dryRun) {
        setPreview(data);
      } else {
        await onImported();
        setFile(null);
        setPreview(null);
        onClose();
      }
    } catch {
      setErrorMsg('Network error saat mengunggah file Excel.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="boq-excel-modal-title"
    >
      <Card className="w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--ssa-border)] pb-3">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet size={20} className="text-[var(--ssa-orange-text)]" aria-hidden="true" />
            <div>
              <h2 id="boq-excel-modal-title" className="text-base font-bold text-[var(--ssa-ink)]">
                Import Excel (.xlsx) : {meta.code} ({meta.shortLabel})
              </h2>
              <p className="text-xs text-[var(--ssa-ink-muted)]">
                Unduh template AHSP, unggah file .xlsx (maks 5 MB), tinjau validasi, lalu konfirmasi impor.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal Import Excel"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[var(--ssa-ink-muted)] hover:bg-[var(--ssa-canvas)] cursor-pointer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[var(--ssa-canvas)] border border-[var(--ssa-border)]">
          <div>
            <p className="text-xs font-mono font-bold uppercase text-[var(--ssa-ink)]">
              Langkah 1: Unduh Template Divisi
            </p>
            <p className="text-xs text-[var(--ssa-ink-muted)]">
              Sudah berisi contoh kode katalog AHSP &amp; kolom Equipment (Rp).
            </p>
          </div>
          <a
            href={`/api/boq/${boqId}/excel/template?division=${encodeURIComponent(section.division)}`}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface)] hover:bg-[var(--ssa-amber-soft)] text-sm font-semibold text-[var(--ssa-ink)] inline-flex items-center gap-2"
          >
            <Download size={15} aria-hidden="true" />
            <span>Download Template .xlsx</span>
          </a>
        </div>

        <div className="space-y-3 p-4 rounded-xl border border-[var(--ssa-border)]">
          <p className="text-xs font-mono font-bold uppercase text-[var(--ssa-ink)]">
            Langkah 2: Unggah &amp; Validasi (Dry-Run)
          </p>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
                setErrorMsg(null);
              }}
              aria-label="Pilih file Excel BoQ"
              className="block w-full text-sm text-[var(--ssa-ink)] file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border file:border-[var(--ssa-border)] file:text-xs file:font-semibold file:bg-[var(--ssa-amber-soft)] file:text-[var(--ssa-ink)] cursor-pointer"
            />
            <Button
              type="button"
              variant="secondary"
              disabled={!file || busy !== null}
              loading={busy === 'dry-run'}
              onClick={() => void runImport(true)}
            >
              <Upload size={15} aria-hidden="true" />
              <span>Preview Validasi</span>
            </Button>
          </div>
        </div>

        {preview && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="olive">Valid: {preview.validCount} baris</Badge>
              {preview.errorCount > 0 && (
                <Badge variant="danger">Error: {preview.errorCount} baris</Badge>
              )}
            </div>

            {preview.errors.length > 0 && (
              <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] space-y-1 max-h-32 overflow-y-auto">
                {preview.errors.map((err, i) => (
                  <p key={i}>
                    Baris {err.rowNumber}: {err.message}
                  </p>
                ))}
              </div>
            )}

            {preview.previewRows.length > 0 && (
              <div className="border border-[var(--ssa-border)] rounded-lg overflow-x-auto max-h-60">
                <table className="w-full text-xs">
                  <thead className="bg-[var(--ssa-amber-soft)] font-mono uppercase text-[var(--ssa-ink)]">
                    <tr>
                      <th className="px-3 py-2 text-left">Baris</th>
                      <th className="px-3 py-2 text-left">Uraian</th>
                      <th className="px-3 py-2 text-center">Sat</th>
                      <th className="px-3 py-2 text-right">Vol</th>
                      <th className="px-3 py-2 text-right">Total (Rp)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ssa-border)]">
                    {preview.previewRows.map((r) => (
                      <tr key={r.rowNumber}>
                        <td className="px-3 py-2 font-mono">{r.rowNumber}</td>
                        <td className="px-3 py-2">
                          <span className="font-semibold text-[var(--ssa-ink)]">{r.itemName}</span>
                          {r.catalogCode && (
                            <span className="ml-1.5 font-mono text-[10px] text-[var(--ssa-ink-muted)]">
                              [{r.catalogCode}]
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center font-mono">{r.unit}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{r.quantity}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                          {formatIdr(r.totalCost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-[var(--ssa-border)]">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy !== null}>
            Batal
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!preview || preview.validCount === 0 || busy !== null}
            loading={busy === 'commit'}
            onClick={() => void runImport(false)}
          >
            <span>Impor {preview?.validCount ?? 0} Baris ke {meta.shortLabel}</span>
          </Button>
        </div>
      </Card>
    </div>
  );
}
