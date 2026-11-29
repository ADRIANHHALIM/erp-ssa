'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Wallet,
  Play,
  Send,
  Download,
  Lock,
  AlertCircle,
} from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { formatIdr } from '@/lib/format';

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
    loadPayroll();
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
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#525B66]">
            HR Command Center · BPJS & PPh21 Compensation
          </p>
          <h2 className="text-2xl font-bold text-[#1E242B] mt-0.5 flex items-center gap-2">
            <Wallet size={22} className="text-[#C2410C]" />
            <span>Payroll Runs & Encrypted Payslips</span>
          </h2>
        </div>

        {isHrAdmin && (
          <form onSubmit={handleRunPayroll} className="flex items-center gap-2">
            <label htmlFor="payroll-period" className="sr-only">
              Payroll Period
            </label>
            <input
              id="payroll-period"
              type="month"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="min-h-[44px] bg-[#FFFFFF] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono text-[#1E242B]"
              required
            />
            <button
              type="submit"
              disabled={busyAction !== null}
              className="min-h-[44px] px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg flex items-center gap-2 cursor-pointer"
            >
              <Play size={16} />
              <span>{busyAction === 'run' ? 'Calculating...' : 'Run Payroll Calculation'}</span>
            </button>
          </form>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <AlertCircle size={18} className="shrink-0 text-red-700" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-8 text-center text-sm text-[#525B66]">
          Loading payroll runs...
        </div>
      ) : runs.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-8 text-center">
          <p className="text-sm font-semibold text-[#1E242B]">No payroll runs finalized yet.</p>
          <p className="text-xs text-[#525B66] mt-1">
            Select a period above and click &ldquo;Run Payroll Calculation&rdquo; to compute BPJS & PPh21 payslips.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {runs.map((run) => (
            <div
              key={run.id}
              className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl overflow-hidden"
            >
              <div className="p-5 border-b border-[#D6D8DC] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-bold px-2.5 py-0.5 rounded bg-[#1E242B] text-white tabular-nums">
                      {run.period}
                    </span>
                    <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded border border-[#D6D8DC] bg-[#F7F6F2] text-[#1E242B]">
                      {run.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#525B66] mt-1.5">
                    Prepared by {run.createdBy.fullName} · {run.payslips.length} payslips · Total Net{' '}
                    <span className="font-mono font-semibold text-[#1E242B] tabular-nums">
                      {formatIdr(run.totalNet)}
                    </span>
                  </p>
                </div>

                {isHrAdmin && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleDispatchRun(run.id)}
                    className="min-h-[44px] px-4 py-2 bg-[#1E242B] hover:bg-[#C2410C] text-white font-semibold text-sm rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Send size={15} />
                    <span>
                      {busyAction === `dispatch-${run.id}`
                        ? 'Dispatching...'
                        : 'Dispatch Payslips via n8n'}
                    </span>
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F7F6F2] border-b border-[#D6D8DC] text-xs font-mono uppercase text-[#525B66]">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3 text-right">Gross Salary</th>
                      <th className="px-4 py-3 text-right">BPJS & PPh21</th>
                      <th className="px-4 py-3 text-right">Net Take-Home</th>
                      <th className="px-4 py-3">Dispatch</th>
                      <th className="px-4 py-3 text-right">Encrypted PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D6D8DC]">
                    {run.payslips.map((slip) => (
                      <tr key={slip.id} className="hover:bg-[#F7F6F2]/60">
                        <td className="px-4 py-3.5">
                          <span className="font-semibold text-[#1E242B] block">
                            {slip.employee.fullName}
                          </span>
                          <span className="text-xs font-mono text-[#525B66] tabular-nums">
                            {slip.employee.nik} · {slip.employee.bankAccount ?? 'N/A'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#1E242B]">
                          {formatIdr(slip.grossSalary)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#525B66]">
                          -{formatIdr(slip.deductions)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-bold tabular-nums text-[#1E242B]">
                          {formatIdr(slip.netSalary)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="text-xs font-mono px-2 py-0.5 rounded border border-[#D6D8DC] bg-[#F7F6F2] text-[#1E242B]">
                            {slip.dispatchStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <a
                            href={`/api/hr/payslips/${slip.id}/pdf`}
                            className="min-h-[44px] px-3 py-2 rounded-lg border border-[#D6D8DC] bg-[#FFFFFF] hover:border-[#C2410C] text-xs font-semibold text-[#1E242B] inline-flex items-center gap-1.5"
                          >
                            <Download size={14} className="text-[#C2410C]" />
                            <span>Download PDF</span>
                          </a>
                          <span className="block text-[10px] font-mono text-[#525B66] mt-1">
                            <Lock size={10} className="inline mr-1" />
                            Password: DDMMYYYY tanggal lahir
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
