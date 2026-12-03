'use client';

import React from 'react';
import { ExecutiveComboChart } from '@/components/ui';
import type { CurrentMonthProjection, MonthlyFinanceRow } from '../types';

interface MonthlyEarningsChartProps {
  history: MonthlyFinanceRow[];
  mtd: CurrentMonthProjection;
  baseSalary: number;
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

function formatPeriodLabel(period: string, isMtd = false): string {
  const [yr, mo] = period.split('-');
  const monthIdx = Number(mo) - 1;
  const label =
    monthIdx >= 0 && monthIdx < 12 ? `${MONTH_SHORT_ID[monthIdx]} ${yr}` : period;
  return isMtd ? `${label} (MTD)` : label;
}

export function MonthlyEarningsChart({
  history,
  mtd,
  baseSalary,
}: MonthlyEarningsChartProps) {
  // Exclude any closed row matching mtd.period so Des 2026 (MTD) appears once at the end
  const closedAsc = [...history]
    .filter((h) => h.period !== mtd.period)
    .sort((a, b) => a.period.localeCompare(b.period));

  const points = [
    ...closedAsc.map((h) => {
      const gross = Math.max(h.grossSalary, 1);
      const allowanceAndOt = h.attendanceAllowance + h.overtimePay;
      const taxAndBpjs = h.pph21 + h.bpjsKesehatan + h.bpjsTk;
      return {
        label: formatPeriodLabel(h.period, false),
        baseMillion: Number((h.baseSalary / 1_000_000).toFixed(2)),
        takeHomeMillion: Number((h.netSalary / 1_000_000).toFixed(2)),
        allowancePct: Number(((allowanceAndOt / gross) * 100).toFixed(1)),
        deductionPct: Number(((taxAndBpjs / gross) * 100).toFixed(1)),
      };
    }),
    (() => {
      const gross = Math.max(mtd.projectedGross, 1);
      const allowanceAndOt = mtd.projectedSiteAllowance + mtd.projectedOvertimePay;
      return {
        label: formatPeriodLabel(mtd.period, true),
        baseMillion: Number((baseSalary / 1_000_000).toFixed(2)),
        takeHomeMillion: Number((mtd.projectedNetSalary / 1_000_000).toFixed(2)),
        allowancePct: Number(((allowanceAndOt / gross) * 100).toFixed(1)),
        deductionPct: Number(((mtd.projectedDeduction / gross) * 100).toFixed(1)),
      };
    })(),
  ];

  return (
    <ExecutiveComboChart
      title="Tren Pendapatan 6 Bulan & Proyeksi MTD"
      subtitle="Perbandingan Gaji Pokok vs Take-Home Pay (Rp Juta) dengan rasio Tunjangan Site/Lembur & PPh 21/BPJS (%)."
      leftAxisUnit="Rp Juta"
      rightAxisUnit="%"
      categories={points.map((p) => p.label)}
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
  );
}
