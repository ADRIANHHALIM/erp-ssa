'use client';

import React, { useState } from 'react';
import { Download, Lock, Send } from 'lucide-react';
import { formatIdr } from '@/lib/format';
import {
  Badge,
  Button,
  Card,
  Table,
  TableContainer,
  TablePaginationBar,
  TableSearchToolbar,
  Td,
  Th,
  Thead,
} from '@/components/ui';

export interface PayslipRow {
  id: string;
  grossSalary: number;
  deductions: number;
  netSalary: number;
  presentDays?: number;
  lateDays?: number;
  absentDays?: number;
  approvedLeaveDays?: number;
  overtimeHours?: number;
  attendanceAllowance?: number;
  overtimePay?: number;
  attendanceDeduction?: number;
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

export interface PayrollRunRow {
  id: string;
  period: string;
  status: 'DRAFT' | 'FINALIZED' | 'DISPATCHED';
  totalNet: number;
  createdAt: string;
  createdBy: { fullName: string };
  payslips: PayslipRow[];
}

interface PayslipTableProps {
  run: PayrollRunRow;
  isHrAdmin: boolean;
  busyAction: string | null;
  onDispatchRun: (runId: string) => void;
}

export function PayslipTable({
  run,
  isHrAdmin,
  busyAction,
  onDispatchRun,
}: PayslipTableProps) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const q = search.trim().toLowerCase();
  const filteredSlips = q
    ? run.payslips.filter(
        (s) =>
          s.employee.fullName.toLowerCase().includes(q) ||
          s.employee.nik.toLowerCase().includes(q) ||
          s.employee.division.toLowerCase().includes(q)
      )
    : run.payslips;
  const pagedSlips = filteredSlips.slice((page - 1) * pageSize, page * pageSize);

  return (
    <Card className="overflow-hidden">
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
            onClick={() => onDispatchRun(run.id)}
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

      <TableContainer label={`Payslips for ${run.period}`} className="border-0 rounded-none">
        {run.payslips.length > 5 && (
          <TableSearchToolbar
            search={search}
            onSearchChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            totalCount={run.payslips.length}
            filteredCount={filteredSlips.length}
          />
        )}
        <Table>
          <Thead>
            <tr>
              <Th>Employee</Th>
              <Th numeric>Hadir / Alpha</Th>
              <Th numeric>Lembur</Th>
              <Th numeric>Tunj. Site &amp; Lembur</Th>
              <Th numeric>Potongan</Th>
              <Th numeric>Take Home Pay</Th>
              <Th>Dispatch</Th>
              <Th numeric>Encrypted PDF</Th>
            </tr>
          </Thead>
          <tbody className="divide-y divide-[var(--ssa-border)]">
            {pagedSlips.map((slip) => (
              <tr key={slip.id} className="hover:bg-[var(--ssa-amber-soft)]/50">
                <Td>
                  <span className="font-semibold text-[var(--ssa-ink)] block">
                    {slip.employee.fullName}
                  </span>
                  <span className="text-xs font-mono text-[var(--ssa-ink-muted)] tabular-nums">
                    {slip.employee.nik} · {slip.employee.bankAccount ?? 'N/A'}
                  </span>
                </Td>
                <Td numeric className="font-mono text-xs text-[var(--ssa-ink)]">
                  {slip.presentDays ?? 0}d / {slip.absentDays ?? 0}d
                </Td>
                <Td numeric className="font-mono text-xs text-[var(--ssa-ink)]">
                  {(slip.overtimeHours ?? 0).toFixed(1)}h
                </Td>
                <Td numeric className="text-[#166534]">
                  +{formatIdr((slip.attendanceAllowance ?? 0) + (slip.overtimePay ?? 0))}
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
                    className="min-h-[44px] px-3 py-2 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface)] hover:border-[var(--ssa-amber)] text-xs font-semibold text-[var(--ssa-ink)] inline-flex items-center gap-1.5"
                  >
                    <Download
                      size={14}
                      className="text-[var(--ssa-orange-text)]"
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
        {filteredSlips.length > 5 && (
          <TablePaginationBar
            totalItems={filteredSlips.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        )}
      </TableContainer>
    </Card>
  );
}
