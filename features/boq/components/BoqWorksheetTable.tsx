'use client';

import React from 'react';
import { Lock, RotateCcw, Trash2 } from 'lucide-react';
import { Badge, Card, Table, TableContainer } from '@/components/ui';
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
    patch: { quantity?: number; materialUnitRate?: number; laborUnitRate?: number }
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
            backend: Jumlah Harga = Volume x (Harga Satuan Material + Harga Satuan Upah)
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
                colSpan={2}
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
                className="px-4 py-2 border-r border-[var(--ssa-border)] text-right w-36"
              >
                UPAH
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--ssa-border)]">
            {activeSection.items.length === 0 ? (
              <tr>
                <td
                  colSpan={canMutateActiveSection ? 8 : 7}
                  className="px-6 py-8 text-center text-sm text-[var(--ssa-ink-muted)]"
                >
                  Belum ada item pekerjaan pada divisi ini. Gunakan panel di bawah untuk
                  menambahkan pekerjaan dari katalog regional atau input manual.
                </td>
              </tr>
            ) : (
              activeSection.items.map((item) => (
                <tr key={item.id} className="hover:bg-[var(--ssa-amber-soft)]/40 align-top">
                  <td className="px-4 py-3.5 font-mono text-xs text-[var(--ssa-ink-muted)] tabular-nums">
                    {item.lineNo}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[var(--ssa-ink)]">{item.itemName}</span>
                      {item.isManuallyEdited && <Badge variant="lemon">Edited by Engineer</Badge>}
                    </div>
                    <span className="block text-xs font-mono text-[var(--ssa-ink-muted)] mt-0.5">
                      {item.catalog?.code ?? 'CUSTOM LINE'}
                      {item.notes ? ` · ${item.notes}` : ''}
                    </span>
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
                        className="w-28 min-h-[38px] text-right bg-[var(--ssa-surface)] border border-[var(--ssa-border)] rounded px-2 py-1 text-sm font-mono tabular-nums focus:border-[var(--ssa-orange)] outline-none"
                      />
                    ) : (
                      <span className="font-mono">{formatIdr(item.laborUnitRate)}</span>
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
