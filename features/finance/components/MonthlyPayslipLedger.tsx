'use client';

import React from 'react';
import { Download } from 'lucide-react';
import { formatIdr } from '@/lib/format';
import { Badge, Card, Table, TableContainer, Td, Th, Thead } from '@/components/ui';
import type { MonthlyFinanceRow } from '../types';

interface MonthlyPayslipLedgerProps {
  rows: MonthlyFinanceRow[];
  highlightedPeriod?: string | null;
}

export function MonthlyPayslipLedger({ rows, highlightedPeriod }: MonthlyPayslipLedgerProps) {
  return (
    <Card className="overflow-hidden">
      <div className="p-5 border-b border-[var(--ssa-border)]">
        <h3 className="text-base font-bold text-[var(--ssa-ink)]">
          Riwayat Slip Gaji &amp; Komponen Kehadiran Bulanan
        </h3>
        <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5">
          Klik &ldquo;Unduh Slip PDF&rdquo; untuk mengunduh slip resmi (password PDF: DDMMYYYY tanggal lahir Anda).
        </p>
      </div>

      <TableContainer label="Riwayat Pendapatan Bulanan" className="border-0 rounded-none">
        <Table>
          <Thead>
            <tr>
              <Th>Periode</Th>
              <Th numeric>Hadir / Telat / OT</Th>
              <Th numeric>Gaji Pokok</Th>
              <Th numeric>Tunj. Site &amp; OT</Th>
              <Th numeric>Reimburse Paid</Th>
              <Th numeric>BPJS &amp; Potongan</Th>
              <Th numeric>PPh 21</Th>
              <Th numeric>Take-Home Pay</Th>
              <Th>Status</Th>
              <Th numeric>Slip PDF</Th>
            </tr>
          </Thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <Td colSpan={10} className="text-center py-8 text-[var(--ssa-ink-muted)]">
                  Belum ada riwayat slip gaji final.
                </Td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr
                  key={r.payslipId}
                  className={
                    highlightedPeriod === r.period
                      ? 'bg-[#FFF7ED] ring-1 ring-inset ring-[#FF5A22]'
                      : 'hover:bg-[var(--ssa-amber-soft)]/30'
                  }
                >
                  <Td className="font-mono font-bold text-[var(--ssa-ink)]">{r.period}</Td>
                  <Td numeric className="font-mono text-xs text-[var(--ssa-ink)]">
                    {r.presentDays}d / {r.lateDays}d / {r.overtimeHours.toFixed(1)}h
                  </Td>
                  <Td numeric className="text-[var(--ssa-ink)]">
                    {formatIdr(r.baseSalary)}
                  </Td>
                  <Td numeric className="text-[#166534]">
                    +{formatIdr(r.attendanceAllowance + r.overtimePay)}
                  </Td>
                  <Td numeric className="text-[#166534]">
                    {r.reimbursementsPaid > 0 ? `+${formatIdr(r.reimbursementsPaid)}` : '-'}
                  </Td>
                  <Td numeric className="text-[var(--ssa-ink-muted)]">
                    -{formatIdr(r.bpjsKesehatan + r.bpjsTk + r.attendanceDeduction)}
                  </Td>
                  <Td numeric className="text-[var(--ssa-ink-muted)]">
                    -{formatIdr(r.pph21)}
                  </Td>
                  <Td numeric className="font-bold text-[var(--ssa-ink)]">
                    {formatIdr(r.netSalary)}
                  </Td>
                  <Td>
                    <Badge variant={r.dispatchStatus === 'SENT' ? 'success' : 'neutral'}>
                      {r.dispatchStatus}
                    </Badge>
                  </Td>
                  <Td numeric>
                    <a
                      href={`/api/hr/payslips/${r.payslipId}/pdf`}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface)] hover:border-[var(--ssa-amber)] text-xs font-semibold text-[var(--ssa-ink)] inline-flex items-center gap-1.5"
                    >
                      <Download size={13} className="text-[var(--ssa-orange-text)]" aria-hidden="true" />
                      <span>Unduh Slip PDF</span>
                    </a>
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
      </TableContainer>
    </Card>
  );
}
