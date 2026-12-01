'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Wallet, Play, Send, Download, Lock } from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { formatIdr } from '@/lib/format';
import {
  Alert,
  Badge,
  Button,
  Card,
  Input,
  PageHeader,
  Table,
  TableContainer,
  Td,
  Th,
  Thead,
} from '@/components/ui';

interface PayslipRow {
  id: string;
  grossSalary: number;
  deductions: number;
  netSalary: number;
  dispatchStatus: 'PENDING' | 'SENT' | 'FAILED';
  dispatchedAt: string | null;
  employee: {
    id: string;
    nik: string;
    fullName: string;
    division: string;
    jobTitle: string;
    bankAccount: string | null;
  };
}

interface PayrollRunRow {
  id: string;
  period: string;
  status: 'DRAFT' | 'FINALIZED' | 'DISPATCHED';
  totalNet: number;
  createdAt: string;
  createdBy: { fullName: string };
  payslips: PayslipRow[];
}

export default function PayrollPage() {
  const { user, showToast } = useERP();
  const [runs, setRuns] = useState<PayrollRunRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('2026-11');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isHrAdmin = user?.role === 'HR_ADMIN';

  const loadPayroll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/hr/payroll', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setRuns(data.payrollRuns ?? []);
      }
    } catch {
      setErrorMsg('Failed to load payroll runs.');
    } finally {
      setLoading(false);
    }
  }, []);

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
            <form onSubmit={handleRunPayroll} className="flex items-center gap-2">
              <label htmlFor="payroll-period" className="sr-only">
                Payroll Period
              </label>
              <Input
                id="payroll-period"
                type="month"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="font-mono w-auto"
                required
              />
              <Button
                type="submit"
                variant="primary"
                disabled={busyAction !== null}
                loading={busyAction === 'run'}
              >
                <Play size={16} aria-hidden="true" />
                <span>{busyAction === 'run' ? 'Calculating...' : 'Run Payroll Calculation'}</span>
              </Button>
            </form>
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
            <Card key={run.id} className="overflow-hidden">
              <div className="p-5 border-b border-[var(--ssa-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <Badge variant="olive">{run.period}</Badge>
                    <Badge variant="sage">{run.status}</Badge>
                  </div>
                  <p className="text-xs text-[var(--ssa-ink-muted)] mt-1.5">
                    Prepared by {run.createdBy.fullName} · {run.payslips.length} payslips · Total Net{' '}
                    <span className="font-mono font-semibold text-[var(--ssa-ink)] tabular-nums">
                      {formatIdr(run.totalNet)}
                    </span>
                  </p>
                </div>

                {isHrAdmin && (
                  <Button
                    variant="primary"
                    disabled={busyAction !== null}
                    loading={busyAction === `dispatch-${run.id}`}
                    onClick={() => handleDispatchRun(run.id)}
                  >
                    <Send size={15} aria-hidden="true" />
                    <span>
                      {busyAction === `dispatch-${run.id}`
                        ? 'Dispatching...'
                        : 'Dispatch Payslips via n8n'}
                    </span>
                  </Button>
                )}
              </div>

              <TableContainer
                label={`Payslips for ${run.period}`}
                className="border-0 rounded-none"
              >
                <Table>
                  <Thead>
                    <tr>
                      <Th>Employee</Th>
                      <Th numeric>Gross Salary</Th>
                      <Th numeric>BPJS &amp; PPh21</Th>
                      <Th numeric>Net Take-Home</Th>
                      <Th>Dispatch</Th>
                      <Th numeric>Encrypted PDF</Th>
                    </tr>
                  </Thead>
                  <tbody className="divide-y divide-[var(--ssa-border)]">
                    {run.payslips.map((slip) => (
                      <tr key={slip.id} className="hover:bg-[var(--ssa-sage-soft)]/50">
                        <Td>
                          <span className="font-semibold text-[var(--ssa-ink)] block">
                            {slip.employee.fullName}
                          </span>
                          <span className="text-xs font-mono text-[var(--ssa-ink-muted)] tabular-nums">
                            {slip.employee.nik} · {slip.employee.bankAccount ?? 'N/A'}
                          </span>
                        </Td>
                        <Td numeric className="text-[var(--ssa-ink)]">
                          {formatIdr(slip.grossSalary)}
                        </Td>
                        <Td numeric className="text-[var(--ssa-ink-muted)]">
                          -{formatIdr(slip.deductions)}
                        </Td>
                        <Td numeric className="font-bold text-[var(--ssa-ink)]">
                          {formatIdr(slip.netSalary)}
                        </Td>
                        <Td>
                          <Badge
                            variant={
                              slip.dispatchStatus === 'SENT'
                                ? 'success'
                                : slip.dispatchStatus === 'FAILED'
                                ? 'danger'
                                : 'neutral'
                            }
                          >
                            {slip.dispatchStatus}
                          </Badge>
                        </Td>
                        <Td numeric>
                          <a
                            href={`/api/hr/payslips/${slip.id}/pdf`}
                            className="min-h-[44px] px-3 py-2 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-pure)] hover:border-[var(--ssa-olive)] text-xs font-semibold text-[var(--ssa-ink)] inline-flex items-center gap-1.5"
                          >
                            <Download
                              size={14}
                              className="text-[var(--ssa-olive-deep)]"
                              aria-hidden="true"
                            />
                            <span>Download PDF</span>
                          </a>
                          <span className="block text-[10px] font-mono text-[var(--ssa-ink-muted)] mt-1">
                            <Lock size={10} className="inline mr-1" aria-hidden="true" />
                            Password: DDMMYYYY tanggal lahir
                          </span>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </TableContainer>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
