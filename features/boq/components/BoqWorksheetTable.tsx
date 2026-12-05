'use client';

import React, { useMemo, useState } from 'react';
import { Lock, RotateCcw, Search, Trash2 } from 'lucide-react';
import { Badge, Card, Input, Table, TableContainer } from '@/components/ui';
import { BOQ_DIVISION_MAP } from '@/lib/businessModules';
import { formatIdr } from '@/lib/format';
import {
  SECTION_STATUS_VARIANT,
  type BoqItemRow,
  type BoqSectionRecord,
} from '../types';

interface BoqWorksheetTableProps {
  activeSection: BoqSectionRecord;
  userRole: string | undefined;
  canMutateActiveSection: boolean;
  busyAction: string | null;
  onUpdateLineField: (
    item: BoqItemRow,
    patch: {
      quantity?: number;
      materialUnitRate?: number;
      laborUnitRate?: number;
      equipmentUnitRate?: number;
    }
  ) => void;
  onResetRate: (itemId: string) => void;
  onDeleteItem: (itemId: string) => void;
  children?: React.ReactNode;
}

export function BoqWorksheetTable({
  activeSection,
  userRole,
  canMutateActiveSection,
  busyAction,
  onUpdateLineField,
  onResetRate,
  onDeleteItem,
  children,
}: BoqWorksheetTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'edited' | 'unprocured'>('all');

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeSection.items.filter((item) => {
      if (filterMode === 'edited' && !item.isManuallyEdited) return false;
      if (filterMode === 'unprocured' && item.procuredQuantity >= item.quantity) return false;
      if (!q) return true;
      return (
        item.itemName.toLowerCase().includes(q) ||
        (item.catalog?.code?.toLowerCase().includes(q) ?? false) ||
        (item.notes?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [activeSection.items, searchQuery, filterMode]);

  const subtotalEquipment = useMemo(
    () => activeSection.items.reduce((sum, it) => sum + it.equipmentTotal, 0),
    [activeSection.items]
  );

  return (
    <Card className="overflow-hidden">
      <div className="p-5 border-b border-[var(--ssa-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="olive">{BOQ_DIVISION_MAP[activeSection.division].code}</Badge>
            <h3 className="text-base font-bold text-[var(--ssa-ink)]">
              {BOQ_DIVISION_MAP[activeSection.division].label}
            </h3>
            <Badge variant={SECTION_STATUS_VARIANT[activeSection.status]}>
              {activeSection.status}
            </Badge>
          </div>
          <p className="text-xs text-[var(--ssa-ink-muted)] mt-1">
            PIC Role:{' '}
            <span className="font-mono font-semibold">{activeSection.assignedRole}</span> · Rumus
            backend: Jumlah Harga = Volume x (Material + Upah + Equipment)
          </p>
        </div>

        {!canMutateActiveSection && (
          <Badge variant="neutral" className="py-1.5">
            <Lock size={14} className="text-[var(--ssa-orange-text)]" aria-hidden="true" />
            <span>
              {['SUBMITTED', 'APPROVED'].includes(activeSection.status)
                ? `Section locked (${activeSection.status})`
                : userRole === 'DIRECTOR' || userRole === 'PROCUREMENT'
                ? 'Read-only view for your role'
                : `Read-only: Owned by ${activeSection.assignedRole}`}
            </span>
          </Badge>
        )}
      </div>

      <div className="px-5 py-3 border-b border-[var(--ssa-border)] bg-[var(--ssa-canvas)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ssa-ink-muted)]"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari uraian, kode AHSP, atau catatan..."
            aria-label="Filter item pekerjaan"
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'all', label: `Semua (${activeSection.items.length})` },
              {
                id: 'edited',
                label: `Edited (${activeSection.items.filter((i) => i.isManuallyEdited).length})`,
              },
              {
                id: 'unprocured',
                label: `Sisa MTO (${activeSection.items.filter((i) => i.procuredQuantity < i.quantity).length})`,
              },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilterMode(pill.id)}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-mono font-semibold border cursor-pointer ${
                filterMode === pill.id
                  ? 'bg-[var(--ssa-amber)] text-[var(--ssa-ink)] border-[var(--ssa-amber)]'
                  : 'bg-[var(--ssa-surface)] text-[var(--ssa-ink-muted)] border-[var(--ssa-border)] hover:text-[var(--ssa-ink)]'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      <TableContainer
        label="BoQ Pekerjaan Struktur Division Table with Material and Upah unit rates"
        className="border-0 rounded-none"
      >
        <Table>
          <thead className="bg-[var(--ssa-amber-soft)] border-b border-[var(--ssa-border)] text-xs font-mono uppercase text-[var(--ssa-ink)]">
            <tr>
              <th
                rowSpan={2}
                scope="col"
                className="px-4 py-3 border-r border-[var(--ssa-border)] w-14"
              >
                NO
              </th>
              <th
                rowSpan={2}
                scope="col"
                className="px-4 py-3 border-r border-[var(--ssa-border)]"
              >
                Uraian Pekerjaan
              </th>
              <th
                rowSpan={2}
                scope="col"
                className="px-3 py-3 border-r border-[var(--ssa-border)] text-center w-20"
              >
                SAT
              </th>
              <th
                rowSpan={2}
                scope="col"
                className="px-4 py-3 border-r border-[var(--ssa-border)] text-right w-32"
              >
                Volume
              </th>
              <th
                colSpan={3}
                scope="colgroup"
                className="px-4 py-2 border-r border-b border-[var(--ssa-border)] text-center text-[var(--ssa-ink)] font-bold"
              >
                Harga Satuan (Rp)
              </th>
              <th
                rowSpan={2}
                scope="col"
                className="px-4 py-3 border-r border-[var(--ssa-border)] text-right w-44"
              >
                Jumlah Harga (Rp)
              </th>
              {canMutateActiveSection && (
                <th rowSpan={2} scope="col" className="px-3 py-3 text-center w-28">
                  Aksi
                </th>
              )}
            </tr>
            <tr>
              <th
                scope="col"
                className="px-4 py-2 border-r border-[var(--ssa-border)] text-right w-36"
              >
                MATERIAL
              </th>
              <th
                scope="col"
                className="px-4 py-2 border-r border-[var(--ssa-border)] text-right w-32"
              >
                UPAH
              </th>
              <th
                scope="col"
                className="px-4 py-2 border-r border-[var(--ssa-border)] text-right w-32"
              >
                EQUIPMENT
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--ssa-border)]">
            {filteredItems.length === 0 ? (
              <tr>
                <td
                  colSpan={canMutateActiveSection ? 9 : 8}
                  className="px-6 py-8 text-center text-sm text-[var(--ssa-ink-muted)]"
                >
                  {activeSection.items.length === 0
                    ? 'Belum ada item pekerjaan pada divisi ini. Gunakan panel di bawah untuk menambahkan pekerjaan dari katalog regional atau input manual.'
                    : 'Tidak ada item yang cocok dengan filter pencarian.'}
                </td>
              </tr>
            ) : (
              filteredItems.map((item) => (
                <tr key={item.id} className="hover:bg-[var(--ssa-amber-soft)]/40 align-top">
                  <td className="px-4 py-3.5 font-mono text-xs text-[var(--ssa-ink-muted)] tabular-nums">
                    {item.lineNo}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[var(--ssa-ink)]">{item.itemName}</span>
                      {item.isManuallyEdited && <Badge variant="lemon">Edited by Engineer</Badge>}
                      {item.procuredQuantity > 0 && (
                        <Badge variant={item.procuredQuantity >= item.quantity ? 'olive' : 'warning'}>
                          Procured: {item.procuredQuantity.toLocaleString('id-ID')} /{' '}
                          {item.quantity.toLocaleString('id-ID')} {item.unit}
                        </Badge>
                      )}
                    </div>
                    <span className="block text-xs font-mono text-[var(--ssa-ink-muted)] mt-0.5">
                      {item.catalog?.code ?? 'CUSTOM LINE'}
                      {item.notes ? ` · ${item.notes}` : ''}
                    </span>
                    <HistoricalPriceLookup query={item.catalog?.code ?? item.itemName} />
                    {item.isManuallyEdited && (
                      <span className="block text-[11px] font-mono text-[var(--ssa-ink-muted)] mt-0.5 tabular-nums">
                        Est. Regional: Mat {formatIdr(item.defaultMaterialRate)} / Upah{' '}
                        {formatIdr(item.defaultLaborRate)}
                        {item.overrideReason ? ` (${item.overrideReason})` : ''}
                      </span>
                    )}
                    {item.aiFlag && (
                      <span className="mt-1 inline-block text-[11px] font-mono text-[var(--ssa-warning)]">
                        AI: {item.aiFlag}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3.5 text-center font-mono text-xs text-[var(--ssa-ink)]">
                    {item.unit}
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums">
                    {canMutateActiveSection ? (
                      <input
                        key={`${item.id}-q-${item.quantity}`}
                        type="number"
                        step="any"
                        min="0.01"
                        defaultValue={item.quantity}
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (Number.isFinite(val) && val > 0 && val !== item.quantity) {
                            onUpdateLineField(item, { quantity: val });
                          }
                        }}
                        aria-label={`Volume for ${item.itemName}`}
                        className="w-24 min-h-[38px] text-right bg-[var(--ssa-surface)] border border-[var(--ssa-border)] rounded px-2 py-1 text-sm font-mono tabular-nums focus:border-[var(--ssa-orange)] outline-none"
                      />
                    ) : (
                      <span className="font-mono">{item.quantity.toLocaleString('id-ID')}</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums">
                    {canMutateActiveSection ? (
                      <input
                        key={`${item.id}-m-${item.materialUnitRate}`}
                        type="number"
                        step="100"
                        min="0"
                        defaultValue={item.materialUnitRate}
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (
                            Number.isFinite(val) &&
                            val >= 0 &&
                            val !== item.materialUnitRate
                          ) {
                            onUpdateLineField(item, { materialUnitRate: val });
                          }
                        }}
                        aria-label={`Harga Satuan Material for ${item.itemName}`}
                        className="w-28 min-h-[38px] text-right bg-[var(--ssa-surface)] border border-[var(--ssa-border)] rounded px-2 py-1 text-sm font-mono tabular-nums focus:border-[var(--ssa-orange)] outline-none"
                      />
                    ) : (
                      <span className="font-mono">{formatIdr(item.materialUnitRate)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums">
                    {canMutateActiveSection ? (
                      <input
                        key={`${item.id}-l-${item.laborUnitRate}`}
                        type="number"
                        step="100"
                        min="0"
                        defaultValue={item.laborUnitRate}
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (Number.isFinite(val) && val >= 0 && val !== item.laborUnitRate) {
                            onUpdateLineField(item, { laborUnitRate: val });
                          }
                        }}
                        aria-label={`Harga Satuan Upah for ${item.itemName}`}
                        className="w-24 min-h-[38px] text-right bg-[var(--ssa-surface)] border border-[var(--ssa-border)] rounded px-2 py-1 text-sm font-mono tabular-nums focus:border-[var(--ssa-orange)] outline-none"
                      />
                    ) : (
                      <span className="font-mono">{formatIdr(item.laborUnitRate)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums">
                    {canMutateActiveSection ? (
                      <input
                        key={`${item.id}-eq-${item.equipmentUnitRate}`}
                        type="number"
                        step="100"
                        min="0"
                        defaultValue={item.equipmentUnitRate}
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (
                            Number.isFinite(val) &&
                            val >= 0 &&
                            val !== item.equipmentUnitRate
                          ) {
                            onUpdateLineField(item, { equipmentUnitRate: val });
                          }
                        }}
                        aria-label={`Harga Satuan Equipment for ${item.itemName}`}
                        className="w-24 min-h-[38px] text-right bg-[var(--ssa-surface)] border border-[var(--ssa-border)] rounded px-2 py-1 text-sm font-mono tabular-nums focus:border-[var(--ssa-orange)] outline-none"
                      />
                    ) : (
                      <span className="font-mono">{formatIdr(item.equipmentUnitRate)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-[var(--ssa-ink)]">
                    {formatIdr(item.totalCost)}
                  </td>
                  {canMutateActiveSection && (
                    <td className="px-3 py-3.5 text-center">
                      <div className="inline-flex items-center gap-1">
                        {item.isManuallyEdited && item.catalogId && (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => onResetRate(item.id)}
                            title="Reset ke Estimasi Regional"
                            aria-label={`Reset rate for ${item.itemName} to regional estimate`}
                            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[var(--ssa-ink-muted)] hover:text-[var(--ssa-orange-text)] hover:bg-[var(--ssa-amber-soft)] cursor-pointer"
                          >
                            <RotateCcw size={15} aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => onDeleteItem(item.id)}
                          aria-label={`Remove ${item.itemName}`}
                          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[var(--ssa-ink-muted)] hover:text-[var(--ssa-danger)] hover:bg-[#FEF2F2] cursor-pointer"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>

          <tfoot className="bg-[var(--ssa-amber-soft)] border-t-2 border-[var(--ssa-border)]">
            <tr>
              <td
                colSpan={4}
                className="px-4 py-3 text-right text-xs font-mono font-bold uppercase text-[var(--ssa-ink)]"
              >
                Subtotal {BOQ_DIVISION_MAP[activeSection.division].shortLabel}
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[var(--ssa-ink-muted)]">
                {formatIdr(activeSection.subtotalMaterial)}
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[var(--ssa-ink-muted)]">
                {formatIdr(activeSection.subtotalLabor)}
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[var(--ssa-ink-muted)]">
                {formatIdr(subtotalEquipment)}
              </td>
              <td className="px-4 py-3 text-right font-mono text-sm font-bold tabular-nums text-[var(--ssa-ink)]">
                {formatIdr(activeSection.sectionTotal)}
              </td>
              {canMutateActiveSection && <td />}
            </tr>
          </tfoot>
        </Table>
      </TableContainer>

      {children}
    </Card>
  );
}

function HistoricalPriceLookup({ query }: { query: string }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<{ lowest: { unitPrice: number; supplier?: { name: string } } | null; median: number | null; latest: { unitPrice: number; recordedDateWib: string } | null } | null>(null);
  async function lookup() {
    setOpen((value) => !value);
    if (result) return;
    const response = await fetch('/api/prices/history?q=' + encodeURIComponent(query), { cache: 'no-store' });
    if (response.ok) setResult(await response.json());
  }
  return <div className="mt-1"><button type="button" onClick={() => void lookup()} className="text-xs font-semibold text-[var(--ssa-orange-text)] underline">Historical price</button>{open && <div className="mt-1 rounded-lg border border-[var(--ssa-border)] bg-white p-2 text-xs shadow-sm">{result ? <p>Lowest {result.lowest ? formatIdr(result.lowest.unitPrice) : '—'} · Median {result.median == null ? '—' : formatIdr(result.median)} · Latest {result.latest ? formatIdr(result.latest.unitPrice) + ' (' + result.latest.recordedDateWib + ')' : '—'}</p> : <span>Loading prices…</span>}</div>}</div>;
}
