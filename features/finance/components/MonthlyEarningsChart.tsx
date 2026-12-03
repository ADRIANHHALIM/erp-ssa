'use client';

import React from 'react';
import { formatIdr } from '@/lib/format';
import { Badge, Card } from '@/components/ui';
import type { CurrentMonthProjection, MonthlyFinanceRow } from '../types';

interface MonthlyEarningsChartProps {
  history: MonthlyFinanceRow[];
  mtd: CurrentMonthProjection;
  baseSalary: number;
}

export function MonthlyEarningsChart({
  history,
  mtd,
  baseSalary,
}: MonthlyEarningsChartProps) {
  const closedAsc = [...history].sort((a, b) => a.period.localeCompare(b.period));
  const bars = [
    ...closedAsc.map((h) => ({
      period: h.period,
      base: h.baseSalary,
      variable: h.attendanceAllowance + h.overtimePay + h.reimbursementsPaid,
      total: h.grossSalary + h.reimbursementsPaid,
      isProjected: false,
    })),
    {
      period: `${mtd.period}*`,
      base: baseSalary,
      variable: mtd.projectedSiteAllowance + mtd.projectedOvertimePay,
      total: mtd.projectedGross,
      isProjected: true,
    },
  ];

  const maxTotal = Math.max(1, ...bars.map((b) => b.total));

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-[var(--ssa-ink)]">
            Tren Pendapatan 6 Bulan &amp; Proyeksi MTD
          </h3>
          <p className="text-xs text-[var(--ssa-ink-muted)]">
            Perbandingan Gaji Pokok vs Tunjangan Site, Lembur &amp; Reimburse (* proyeksi MTD).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <span className="inline-flex items-center gap-1.5 text-[var(--ssa-ink)]">
            <span className="w-3 h-3 rounded-sm bg-[#FF9A00] inline-block" aria-hidden="true" />
            Gaji Pokok
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--ssa-ink)]">
            <span className="w-3 h-3 rounded-sm bg-[#FF5A22] inline-block" aria-hidden="true" />
            Tunj. Site, Lembur &amp; Reimburse
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end pt-2">
        {bars.map((bar) => {
          const baseH = Math.round((bar.base / maxTotal) * 120);
          const varH = Math.round((bar.variable / maxTotal) * 120);
          return (
            <div
              key={bar.period}
              className="rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-subtle)] p-3 flex flex-col justify-end gap-2"
            >
              <div className="h-[130px] flex flex-col justify-end items-center">
                <div
                  style={{ height: `${Math.max(4, varH)}px` }}
                  className={`w-10 rounded-t bg-[#FF5A22] ${bar.isProjected ? 'opacity-75' : ''}`}
                  title={`Variabel: ${formatIdr(bar.variable)}`}
                />
                <div
                  style={{ height: `${Math.max(12, baseH)}px` }}
                  className={`w-10 rounded-b bg-[#FF9A00] ${bar.isProjected ? 'opacity-75' : ''}`}
                  title={`Pokok: ${formatIdr(bar.base)}`}
                />
              </div>
              <div className="text-center">
                <div className="text-xs font-mono font-bold text-[var(--ssa-ink)]">
                  {bar.period}
                </div>
                <div className="text-[11px] font-mono text-[var(--ssa-ink-muted)] tabular-nums">
                  {formatIdr(bar.total)}
                </div>
                {bar.isProjected && (
                  <Badge variant="lemon" className="mt-1">
                    MTD Live
                  </Badge>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
