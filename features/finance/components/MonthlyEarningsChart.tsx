'use client';

import React, { useState } from 'react';
import { ExecutiveComboChart } from '@/components/ui';
import type { CurrentMonthProjection, MonthlyFinanceRow } from '../types';

interface MonthlyEarningsChartProps {
  history: MonthlyFinanceRow[];
  mtd: CurrentMonthProjection;
  baseSalary: number;
  selectedPeriod?: string | null;
  onSelectPeriod?: (period: string | null) => void;
}

const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const MONTH_FULL_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function formatPeriodLabels(
  period: string,
  isMtd = false
): { shortLabel: string; fullLabel: string } {
  const [yr, mo] = period.split('-');
  const monthIdx = Number(mo) - 1;
  const shortYr = yr ? yr.slice(-2) : '';
  const shortMo = monthIdx >= 0 && monthIdx < 12 ? MONTH_SHORT_ID[monthIdx] : period;
  const fullMo = monthIdx >= 0 && monthIdx < 12 ? MONTH_FULL_ID[monthIdx] : period;
  return {
    shortLabel: isMtd ? `${shortMo} '${shortYr}*` : `${shortMo} '${shortYr}`,
    fullLabel: isMtd ? `${fullMo} ${yr} (Proyeksi MTD)` : `${fullMo} ${yr}`,
  };
}

export function MonthlyEarningsChart({
  history,
  mtd,
  baseSalary,
  selectedPeriod = null,
  onSelectPeriod,
}: MonthlyEarningsChartProps) {
  const [range, setRange] = useState<'6M' | '12M'>('12M');

  const closedAsc = [...history]
    .filter((h) => h.period !== mtd.period)
    .sort((a, b) => a.period.localeCompare(b.period));

  const slicedClosed = range === '6M' ? closedAsc.slice(-5) : closedAsc.slice(-12);

  const points = [
    ...slicedClosed.map((h) => {
      const gross = Math.max(h.grossSalary, 1);
      const allowanceAndOt = h.attendanceAllowance + h.overtimePay;
      const taxAndBpjs = h.pph21 + h.bpjsKesehatan + h.bpjsTk;
      const labels = formatPeriodLabels(h.period, false);
      return {
        key: h.period,
        ...labels,
        baseMillion: Number((h.baseSalary / 1_000_000).toFixed(2)),
        takeHomeMillion: Number((h.netSalary / 1_000_000).toFixed(2)),
        allowancePct: Number(((allowanceAndOt / gross) * 100).toFixed(1)),
        deductionPct: Number(((taxAndBpjs / gross) * 100).toFixed(1)),
      };
    }),
    (() => {
      const gross = Math.max(mtd.projectedGross, 1);
      const allowanceAndOt = mtd.projectedSiteAllowance + mtd.projectedOvertimePay;
      const labels = formatPeriodLabels(mtd.period, true);
      return {
        key: mtd.period,
        ...labels,
        baseMillion: Number((baseSalary / 1_000_000).toFixed(2)),
        takeHomeMillion: Number((mtd.projectedNetSalary / 1_000_000).toFixed(2)),
        allowancePct: Number(((allowanceAndOt / gross) * 100).toFixed(1)),
        deductionPct: Number(((mtd.projectedDeduction / gross) * 100).toFixed(1)),
      };
    })(),
  ];

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-end gap-1.5">
        {(
          [
            { id: '6M', label: '6 Bulan' },
            { id: '12M', label: '12 Bulan (1 Tahun)' },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setRange(opt.id)}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-mono font-semibold border cursor-pointer ${
              range === opt.id
                ? 'bg-[var(--ssa-amber)] text-[var(--ssa-ink)] border-[var(--ssa-amber)]'
                : 'bg-[var(--ssa-surface)] text-[var(--ssa-ink-muted)] border-[var(--ssa-border)] hover:text-[var(--ssa-ink)]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <ExecutiveComboChart
        title={
          range === '12M'
            ? 'Tren Pendapatan 12 Bulan (1 Tahun) & Proyeksi MTD'
            : 'Tren Pendapatan 6 Bulan & Proyeksi MTD'
        }
        subtitle="Perbandingan Gaji Pokok vs Take-Home Pay (Rp Juta) dengan rasio Tunjangan Site/Lembur & PPh 21/BPJS (%)."
      leftAxisUnit="Rp Juta"
      rightAxisUnit="%"
      selectedCategory={selectedPeriod}
      onSelectCategory={onSelectPeriod}
      categories={points.map((p) => ({
        key: p.key,
        label: p.fullLabel,
        shortLabel: p.shortLabel,
        fullLabel: p.fullLabel,
      }))}
      bars={[
        {
          name: 'Gaji Pokok',
          values: points.map((p) => p.baseMillion),
          color: '#1E293B',
          strokeColor: '#0F172A',
        },
        {
          name: 'Take-Home Pay',
          values: points.map((p) => p.takeHomeMillion),
          color: '#FF9A00',
          strokeColor: '#D97706',
        },
      ]}
      lines={[
        {
          name: 'Tunj. Site & Lembur (%)',
          values: points.map((p) => p.allowancePct),
          color: '#FF5A22',
        },
        {
          name: 'PPh 21 & BPJS (%)',
          values: points.map((p) => p.deductionPct),
          color: '#0F766E',
        },
      ]}
      formatLeftValue={(v) => `Rp ${v.toFixed(2)} Jt`}
      formatRightValue={(v) => `${v.toFixed(1)}%`}
      />
    </div>
  );
}
