'use client';

import React from 'react';
import { formatIdr } from '@/lib/format';
import { StatCard } from '@/components/ui';
import type { CurrentMonthProjection, FinanceYtdSummary } from '../types';

interface YtdIncomeCardsProps {
  ytd: FinanceYtdSummary;
  mtd: CurrentMonthProjection;
}

export function YtdIncomeCards({ ytd, mtd }: YtdIncomeCardsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
      <StatCard
        highlighted
        title="Total Take-Home YTD"
        value={formatIdr(ytd.totalNet + ytd.totalReimbursementsPaid)}
        caption={`${ytd.monthsPaid} periode gaji + reimburse cair`}
      />
      <StatCard
        title={`Estimasi Bulan Berjalan (${mtd.period})`}
        value={formatIdr(mtd.projectedNetSalary)}
        caption={`${mtd.presentDays} hari hadir · ${mtd.overtimeHours.toFixed(1)} jam lembur (MTD)`}
      />
      <StatCard
        title="Tunjangan Site & Lembur YTD"
        value={formatIdr(ytd.totalSiteAllowance + ytd.totalOvertimePay)}
        caption={`${ytd.totalPresentDays} hari hadir · ${ytd.totalOvertimeHours.toFixed(1)}h OT`}
      />
      <StatCard
        title="Pajak PPh 21 & BPJS YTD"
        value={formatIdr(ytd.totalPph21 + ytd.totalBpjsKesehatan + ytd.totalBpjsTk)}
        caption={`PPh21 ${formatIdr(ytd.totalPph21)} · BPJS ${formatIdr(ytd.totalBpjsKesehatan + ytd.totalBpjsTk)}`}
      />
    </div>
  );
}
