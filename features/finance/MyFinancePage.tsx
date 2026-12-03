'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { Alert, Button, Card, EpcFinanceLedgerIcon, PageHeader } from '@/components/ui';
import type { MyFinanceSummaryResponse } from './types';
import { YtdIncomeCards } from './components/YtdIncomeCards';
import { MonthlyEarningsChart } from './components/MonthlyEarningsChart';
import { MonthlyPayslipLedger } from './components/MonthlyPayslipLedger';
import { TaxBpjsSummaryCard } from './components/TaxBpjsSummaryCard';
import { ExpenseClaimsTab } from './components/ExpenseClaimsTab';

export function MyFinancePage() {
  const { user } = useERP();
  const [summary, setSummary] = useState<MyFinanceSummaryResponse | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isPrivileged = user?.role === 'HR_ADMIN' || user?.role === 'DIRECTOR';

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/finance/my-summary', { credentials: 'include' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setErrorMsg(body.error ?? 'Gagal memuat ringkasan keuangan pribadi.');
        return;
      }
      const data: MyFinanceSummaryResponse = await res.json();
      setSummary(data);
    } catch {
      setErrorMsg('Koneksi terputus saat memuat data keuangan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadSummary();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadSummary]);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker={`Personal Compensation & Ledger · ${summary?.employee.nik ?? user?.email ?? ''}`}
        title="My Finance & Income (Keuangan Saya)"
        icon={<EpcFinanceLedgerIcon size={18} />}
        actions={
          <Button variant="outline" onClick={loadSummary}>
            <RefreshCw size={14} aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        }
      />

      {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

      {loading || !summary ? (
        <Card className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
          Memuat data gaji 6 bulan, proyeksi MTD &amp; riwayat reimburse...
        </Card>
      ) : (
        <>
          <YtdIncomeCards ytd={summary.ytd} mtd={summary.currentMonthProjection} />

          <MonthlyEarningsChart
            history={summary.monthlyHistory}
            mtd={summary.currentMonthProjection}
            baseSalary={summary.employee.baseSalary}
            selectedPeriod={selectedPeriod}
            onSelectPeriod={setSelectedPeriod}
          />

          <MonthlyPayslipLedger
            rows={summary.monthlyHistory}
            highlightedPeriod={selectedPeriod}
          />

          <TaxBpjsSummaryCard employee={summary.employee} tax={summary.annualTaxPreview} />

          <ExpenseClaimsTab
            myClaims={summary.expenseClaims}
            isPrivileged={isPrivileged}
            onRefreshSummary={() => void loadSummary()}
          />
        </>
      )}
    </div>
  );
}
