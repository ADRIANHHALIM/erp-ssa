'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Wallet } from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { Alert, Card, PageHeader } from '@/components/ui';
import { PayrollRunForm } from './components/PayrollRunForm';
import { PayrollRunRow, PayslipTable } from './components/PayslipTable';

export function PayrollPage() {
  const { user, showToast, wibPeriod } = useERP();
  const [runs, setRuns] = useState<PayrollRunRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState(() => {
    if (typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location.search).get('period');
      if (q && /^\d{4}-\d{2}$/.test(q)) return q;
    }
    return wibPeriod;
  });
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isHrAdmin = user?.role === 'HR_ADMIN';

  const loadPayroll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/hr/payroll${period ? `?period=${encodeURIComponent(period)}` : ''}`,
        { credentials: 'include' }
      );
      if (res.ok) {
        const data = await res.json();
        setRuns(data.payrollRuns ?? []);
      }
    } catch {
      setErrorMsg('Failed to load payroll runs.');
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPayroll();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadPayroll]);

  const handleRunPayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('run');
    setErrorMsg(null);
    try {
      const res = await fetch('/api/hr/payroll/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ period }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to run payroll');
        return;
      }
      showToast(`Payroll run finalized for ${period}`);
      await loadPayroll();
    } finally {
      setBusyAction(null);
    }
  };

  const handleDispatchRun = async (runId: string) => {
    setBusyAction(`dispatch-${runId}`);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/hr/payroll/${runId}/dispatch`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to dispatch payroll');
        return;
      }
      showToast(`Queued ${data.queuedCount} payslip events for n8n + Stirling-PDF`);
      await loadPayroll();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="HR Command Center · BPJS & PPh21 Compensation"
        title="Payroll Runs & Encrypted Payslips"
        icon={<Wallet size={18} />}
        actions={
          isHrAdmin && (
            <PayrollRunForm
              period={period}
              busy={busyAction !== null}
              onPeriodChange={setPeriod}
              onSubmit={handleRunPayroll}
            />
          )
        }
      />

      {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

      {loading ? (
        <Card className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
          Loading payroll runs...
        </Card>
      ) : runs.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-semibold text-[var(--ssa-ink)]">
            No payroll runs finalized yet.
          </p>
          <p className="text-xs text-[var(--ssa-ink-muted)] mt-1">
            Select a period above and click &ldquo;Run Payroll Calculation&rdquo; to compute BPJS &amp; PPh21 payslips.
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          {runs.map((run) => (
            <PayslipTable
              key={run.id}
              run={run}
              isHrAdmin={isHrAdmin}
              busyAction={busyAction}
              onDispatchRun={handleDispatchRun}
            />
          ))}
        </div>
      )}
    </div>
  );
}
