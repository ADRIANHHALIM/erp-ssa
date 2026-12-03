'use client';

import React, { useMemo, useState } from 'react';
import { Calculator, Save } from 'lucide-react';
import { Badge, Button, Card, ExecutiveComboChart, Input } from '@/components/ui';
import { BOQ_DIVISION_MAP } from '@/lib/businessModules';
import { formatIdr } from '@/lib/format';
import type { BoqRecord } from '../types';

interface RabRecapitulationCardProps {
  boq: BoqRecord;
  canEditRabRates: boolean;
  busyAction: string | null;
  activeDivision?: string | null;
  onSelectDivision?: (division: string | null) => void;
  onSaveRabRates: (rates: {
    ohpPercent: number;
    contingencyPercent: number;
    ppnPercent: number;
  }) => Promise<void>;
}

export function RabRecapitulationCard({
  boq,
  canEditRabRates,
  busyAction,
  activeDivision = null,
  onSelectDivision,
  onSaveRabRates,
}: RabRecapitulationCardProps) {
  const rab = boq.rabSummary;
  const [ohp, setOhp] = useState(String(rab.ohpPercent));
  const [contingency, setContingency] = useState(String(rab.contingencyPercent));
  const [ppn, setPpn] = useState(String(rab.ppnPercent));

  const isDirty =
    Number(ohp) !== rab.ohpPercent ||
    Number(contingency) !== rab.contingencyPercent ||
    Number(ppn) !== rab.ppnPercent;

  const isLocked = boq.status === 'APPROVED' || boq.status === 'CONVERTED_TO_PR';

  const divisionChartData = useMemo(() => {
    const totalAllSections = Math.max(
      boq.sections.reduce((sum, sec) => sum + sec.sectionTotal, 0),
      1
    );
    return boq.sections.map((sec) => {
      const meta = BOQ_DIVISION_MAP[sec.division];
      const eqTotal = sec.items.reduce((sum, it) => sum + it.equipmentTotal, 0);
      const laborAndEq = sec.subtotalLabor + eqTotal;
      return {
        key: sec.division,
        shortLabel: `${meta.code}: ${meta.shortLabel}`,
        fullLabel: `${meta.code} — ${meta.label}`,
        materialMillion: Number((sec.subtotalMaterial / 1_000_000).toFixed(2)),
        laborEqMillion: Number((laborAndEq / 1_000_000).toFixed(2)),
        sharePct: Number(((sec.sectionTotal / totalAllSections) * 100).toFixed(1)),
      };
    });
  }, [boq.sections]);

  return (
    <div className="space-y-4">
      <Card className="p-5 border-[var(--ssa-border)] bg-[var(--ssa-surface)]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--ssa-border)]">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="w-9 h-9 rounded-lg bg-[var(--ssa-amber-soft)] border border-[var(--ssa-border)] flex items-center justify-center">
            <Calculator size={18} className="text-[var(--ssa-orange-text)]" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[var(--ssa-ink)]">
              Rekapitulasi RAB EPC Grade 7
            </h3>
            <p className="text-xs text-[var(--ssa-ink-muted)]">
              Pemisahan Direct Cost (Div I–III), Indirect &amp; HSE (Div IV + Mobilisasi), Sewa Alat, OHP, Contingency &amp; PPN
            </p>
          </div>
        </div>
        <Badge variant="olive">
          Equipment Breakdown: {formatIdr(rab.equipmentTotal)}
        </Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4">
        <div className="lg:col-span-7 space-y-2 text-sm">
          <div className="flex items-center justify-between py-1.5 border-b border-[var(--ssa-border)]/60">
            <span className="text-[var(--ssa-ink-muted)]">
              A. Direct Cost (Divisi I – III)
            </span>
            <span className="font-mono font-semibold tabular-nums text-[var(--ssa-ink)]">
              {formatIdr(rab.directCostTotal)}
            </span>
          </div>
          <div className="flex items-center justify-between py-1.5 border-b border-[var(--ssa-border)]/60">
            <span className="text-[var(--ssa-ink-muted)]">
              B. Indirect Cost (Divisi IV HSE + Mobilisasi {boq.totalWeightTon}t)
            </span>
            <span className="font-mono font-semibold tabular-nums text-[var(--ssa-ink)]">
              {formatIdr(rab.indirectCostTotal)}
            </span>
          </div>
          <div className="flex items-center justify-between py-1.5 border-b border-[var(--ssa-border)]/60">
            <span className="font-semibold text-[var(--ssa-ink)]">
              C. Subtotal RAB Sebelum OHP &amp; Pajak (A + B)
            </span>
            <span className="font-mono font-bold tabular-nums text-[var(--ssa-ink)]">
              {formatIdr(rab.subtotalBeforeOverhead)}
            </span>
          </div>
          <div className="flex items-center justify-between py-1.5 border-b border-[var(--ssa-border)]/60">
            <span className="text-[var(--ssa-ink-muted)]">
              D. Overhead &amp; Profit (OHP {rab.ohpPercent}%)
            </span>
            <span className="font-mono tabular-nums text-[var(--ssa-ink)]">
              {formatIdr(rab.ohpAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between py-1.5 border-b border-[var(--ssa-border)]/60">
            <span className="text-[var(--ssa-ink-muted)]">
              E. Contingency ({rab.contingencyPercent}%)
            </span>
            <span className="font-mono tabular-nums text-[var(--ssa-ink)]">
              {formatIdr(rab.contingencyAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between py-1.5 border-b border-[var(--ssa-border)]/60">
            <span className="font-semibold text-[var(--ssa-ink)]">
              F. Dasar Pengenaan Pajak / DPP (C + D + E)
            </span>
            <span className="font-mono font-bold tabular-nums text-[var(--ssa-ink)]">
              {formatIdr(rab.dppTotal)}
            </span>
          </div>
          <div className="flex items-center justify-between py-1.5 border-b border-[var(--ssa-border)]/60">
            <span className="text-[var(--ssa-ink-muted)]">
              G. PPN ({rab.ppnPercent}%)
            </span>
            <span className="font-mono tabular-nums text-[var(--ssa-ink)]">
              {formatIdr(rab.ppnAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between pt-2 px-3 py-2.5 rounded-lg bg-[var(--ssa-amber-soft)] border border-[var(--ssa-border)]">
            <span className="text-xs font-mono font-bold uppercase text-[var(--ssa-ink)]">
              Grand Total RAB (Inc. PPN {rab.ppnPercent}%)
            </span>
            <span className="text-lg font-mono font-extrabold tabular-nums text-[var(--ssa-ink)]">
              {formatIdr(rab.grandTotalWithTax)}
            </span>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-[var(--ssa-border)] bg-[var(--ssa-canvas)] p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono font-bold uppercase text-[var(--ssa-ink)]">
                Parameter Markup &amp; Pajak
              </span>
              {isLocked && <Badge variant="neutral">Locked</Badge>}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label
                  htmlFor="rab-ohp-input"
                  className="block text-[11px] font-mono uppercase text-[var(--ssa-ink-muted)] mb-1"
                >
                  OHP (%)
                </label>
                <Input
                  id="rab-ohp-input"
                  type="number"
                  step="0.5"
                  min="0"
                  max="50"
                  disabled={!canEditRabRates || isLocked || busyAction !== null}
                  value={ohp}
                  onChange={(e) => setOhp(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="rab-cont-input"
                  className="block text-[11px] font-mono uppercase text-[var(--ssa-ink-muted)] mb-1"
                >
                  Cont. (%)
                </label>
                <Input
                  id="rab-cont-input"
                  type="number"
                  step="0.5"
                  min="0"
                  max="30"
                  disabled={!canEditRabRates || isLocked || busyAction !== null}
                  value={contingency}
                  onChange={(e) => setContingency(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="rab-ppn-input"
                  className="block text-[11px] font-mono uppercase text-[var(--ssa-ink-muted)] mb-1"
                >
                  PPN (%)
                </label>
                <Input
                  id="rab-ppn-input"
                  type="number"
                  step="0.5"
                  min="0"
                  max="20"
                  disabled={!canEditRabRates || isLocked || busyAction !== null}
                  value={ppn}
                  onChange={(e) => setPpn(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
            </div>

            <p className="text-xs text-[var(--ssa-ink-muted)]">
              Komponen Material: <span className="font-mono tabular-nums font-semibold">{formatIdr(rab.subtotalMaterial)}</span> · Upah:{' '}
              <span className="font-mono tabular-nums font-semibold">{formatIdr(rab.subtotalLabor)}</span> · Equipment:{' '}
              <span className="font-mono tabular-nums font-semibold">{formatIdr(rab.equipmentTotal)}</span>
            </p>
          </div>

          {canEditRabRates && !isLocked && (
            <Button
              type="button"
              variant="secondary"
              disabled={!isDirty || busyAction !== null}
              loading={busyAction === 'save-rab-rates'}
              onClick={() =>
                void onSaveRabRates({
                  ohpPercent: Number(ohp) || 0,
                  contingencyPercent: Number(contingency) || 0,
                  ppnPercent: Number(ppn) || 0,
                })
              }
            >
              <Save size={15} aria-hidden="true" />
              <span>Simpan Tarif OHP &amp; Pajak</span>
            </Button>
          )}
        </div>
      </div>
      </Card>

      <ExecutiveComboChart
        title="Analisis Biaya & Proporsi Divisi BoQ"
        subtitle="Perbandingan Material Direct vs Upah & Equipment (Rp Juta) serta kontribusi biaya (%) per divisi EPC."
        leftAxisUnit="Rp Juta"
        rightAxisUnit="%"
        defaultOpen={false}
        selectedCategory={activeDivision}
        onSelectCategory={onSelectDivision}
        categories={divisionChartData.map((d) => ({
          key: d.key,
          label: d.fullLabel,
          shortLabel: d.shortLabel,
          fullLabel: d.fullLabel,
        }))}
        bars={[
          {
            name: 'Material Direct',
            values: divisionChartData.map((d) => d.materialMillion),
            color: '#1E293B',
            strokeColor: '#0F172A',
          },
          {
            name: 'Upah & Equipment',
            values: divisionChartData.map((d) => d.laborEqMillion),
            color: '#FF9A00',
            strokeColor: '#D97706',
          },
        ]}
        lines={[
          {
            name: 'Kontribusi Biaya (%)',
            values: divisionChartData.map((d) => d.sharePct),
            color: '#FF5A22',
          },
        ]}
        formatLeftValue={(v) => `Rp ${v.toFixed(2)} Jt`}
        formatRightValue={(v) => `${v.toFixed(1)}%`}
      />
    </div>
  );
}
