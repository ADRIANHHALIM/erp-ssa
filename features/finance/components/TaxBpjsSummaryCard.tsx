'use client';

import React from 'react';
import { formatIdr } from '@/lib/format';
import { Card } from '@/components/ui';
import type { AnnualTaxPreview, FinanceEmployeeProfile } from '../types';

interface TaxBpjsSummaryCardProps {
  employee: FinanceEmployeeProfile;
  tax: AnnualTaxPreview;
}

export function TaxBpjsSummaryCard({ employee, tax }: TaxBpjsSummaryCardProps) {
  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--ssa-border)]">
        <div>
          <h3 className="text-base font-bold text-[var(--ssa-ink)]">
            Ringkasan Pajak 1721-A1 &amp; Iuran BPJS ({tax.taxYear} YTD)
          </h3>
          <p className="text-xs text-[var(--ssa-ink-muted)]">
            {employee.fullName} ({employee.nik}) · Rekening: {employee.bankAccountMasked}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
        <div className="p-3 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-subtle)]">
          <span className="text-[var(--ssa-ink-muted)] block">Penghasilan Bruto YTD</span>
          <strong className="text-sm text-[var(--ssa-ink)] mt-1 block">
            {formatIdr(tax.brutoYtd)}
          </strong>
        </div>
        <div className="p-3 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-subtle)]">
          <span className="text-[var(--ssa-ink-muted)] block">Iuran BPJS Kes &amp; TK (4%)</span>
          <strong className="text-sm text-[var(--ssa-ink)] mt-1 block">
            {formatIdr(tax.iuranBpjsYtd)}
          </strong>
        </div>
        <div className="p-3 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-subtle)]">
          <span className="text-[var(--ssa-ink-muted)] block">PPh 21 Dipotong YTD</span>
          <strong className="text-sm text-[var(--ssa-ink)] mt-1 block">
            {formatIdr(tax.pph21Ytd)}
          </strong>
        </div>
        <div className="p-3 rounded-lg border border-[var(--ssa-amber-border)] bg-[var(--ssa-amber-soft)]">
          <span className="text-[var(--ssa-ink-muted)] block">Total Take-Home + Reimburse</span>
          <strong className="text-sm text-[var(--ssa-ink)] mt-1 block">
            {formatIdr(tax.takeHomeNetYtd)}
          </strong>
        </div>
      </div>
    </Card>
  );
}
