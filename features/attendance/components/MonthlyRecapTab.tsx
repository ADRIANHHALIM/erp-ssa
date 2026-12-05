'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { ArrowRight, Download } from 'lucide-react';
import { formatIdr, formatWibPeriodLabel } from '@/lib/format';
import { getRollingPeriods, getWibParts } from '@/lib/worldTime';
import {
  Alert,
  Badge,
  Card,
  Field,
  Select,
  StatCard,
  Table,
  TableContainer,
  TablePaginationBar,
  TableSearchToolbar,
  Td,
  Th,
  Thead,
} from '@/components/ui';
import type { MonthlyRecapRow } from '../types';

interface MonthlyRecapTabProps {
  divisions: string[];
  liveSyncTick?: number;
}

export function MonthlyRecapTab({ divisions, liveSyncTick = 0 }: MonthlyRecapTabProps) {
  const [period, setPeriod] = useState<string>(() => getWibParts().period);
  const [division, setDivision] = useState<string>('ALL');
  const [workingDays, setWorkingDays] = useState<number>(0);
  const [rows, setRows] = useState<MonthlyRecapRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const loadRecap = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      setErrorMsg(null);
    try {
      const params = new URLSearchParams({ period });
      if (division !== 'ALL') params.set('division', division);
      const res = await fetch(`/api/attendance/recap?${params.toString()}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setErrorMsg(body.error ?? 'Gagal memuat rekap bulanan.');
        return;
      }
      const data = await res.json();
      setWorkingDays(data.workingDaysElapsed ?? 0);
      setRows(data.rows ?? []);
    } catch {
      setErrorMsg('Koneksi terputus saat memuat rekap bulanan.');
    } finally {
      setLoading(false);
    }
  }, [period, division]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadRecap(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [loadRecap]);

  useEffect(() => {
    if (liveSyncTick === 0) return;
    const timer = setTimeout(() => {
      void loadRecap(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [loadRecap, liveSyncTick]);

  const totalPresent = rows.reduce((s, r) => s + r.presentDays, 0);
  const totalOvertimeH = rows.reduce((s, r) => s + r.overtimeHours, 0);
  const totalEstAllowance = rows.reduce(
    (s, r) => s + r.estimatedSiteAllowance + r.estimatedOvertimePay,
    0
  );
  const totalEstDeduction = rows.reduce((s, r) => s + r.estimatedDeduction, 0);

  const csvUrl = `/api/attendance/recap?period=${encodeURIComponent(period)}${
    division !== 'ALL' ? `&division=${encodeURIComponent(division)}` : ''
  }&format=csv`;

  const q = search.trim().toLowerCase();
  const filteredRows = q
    ? rows.filter(
        (r) =>
          r.fullName.toLowerCase().includes(q) ||
          r.nik.toLowerCase().includes(q) ||
          r.division.toLowerCase().includes(q)
      )
    : rows;
  const pagedRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full lg:w-auto">
          <Field id="recap-period" label="Periode Bulan (1 Tahun)">
            <Select
              id="recap-period"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            >
              {[...getRollingPeriods(13)].reverse().map((p) => (
                <option key={p} value={p}>
                  {p} ({formatWibPeriodLabel(p, 'short')})
                </option>
              ))}
            </Select>
          </Field>
          <Field id="recap-division" label="Filter Divisi">
            <Select
              id="recap-division"
              value={division}
              onChange={(e) => setDivision(e.target.value)}
            >
              <option value="ALL">Semua Divisi</option>
              {divisions.map((div) => (
                <option key={div} value={div}>
                  {div}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={csvUrl}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface)] hover:border-[var(--ssa-amber)] text-xs font-semibold text-[var(--ssa-ink)] inline-flex items-center gap-1.5"
          >
            <Download size={14} aria-hidden="true" />
            <span>Export CSV</span>
          </a>
          <Link
            href={`/dashboard/payroll?period=${encodeURIComponent(period)}`}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-[var(--ssa-orange)] hover:bg-[var(--ssa-orange-hover)] text-[var(--ssa-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <span>Proses ke Payroll</span>
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </Card>

      {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          title="Hari Kerja Berjalan"
          value={`${workingDays} hari`}
          caption={`Periode ${period} (Sen–Jum)`}
        />
        <StatCard
          title="Total Hari Hadir"
          value={`${totalPresent} hari`}
          caption={`${rows.length} karyawan aktif`}
        />
        <StatCard
          title="Est. Tunj. Site & Lembur"
          value={formatIdr(totalEstAllowance)}
          caption={`Total ${totalOvertimeH.toFixed(1)} jam lembur`}
          highlighted
        />
        <StatCard
          title="Est. Potongan Alpha"
          value={formatIdr(totalEstDeduction)}
          caption="Di luar cuti & PTW disetujui"
        />
      </div>

      <TableContainer label={`Rekap Absensi Bulanan ${period}`}>
        <TableSearchToolbar
          search={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          totalCount={rows.length}
          filteredCount={filteredRows.length}
        />
        <Table>
          <Thead>
            <tr>
              <Th>Karyawan &amp; Divisi</Th>
              <Th numeric>Hadir</Th>
              <Th numeric>Telat</Th>
              <Th numeric>Lembur (Jam)</Th>
              <Th numeric>Cuti / PTW</Th>
              <Th numeric>Alpha</Th>
              <Th numeric>Est. Tunj. &amp; Lembur</Th>
              <Th numeric>Est. Potongan</Th>
            </tr>
          </Thead>
          <tbody>
            {loading ? (
              <tr>
                <Td colSpan={8} className="text-center py-8 text-[var(--ssa-ink-muted)]">
                  Menghitung rekap absensi bulanan...
                </Td>
              </tr>
            ) : pagedRows.length === 0 ? (
              <tr>
                <Td colSpan={8} className="text-center py-8 text-[var(--ssa-ink-muted)]">
                  Tidak ada data rekap untuk filter saat ini.
                </Td>
              </tr>
            ) : (
              pagedRows.map((r) => (
                <tr key={r.employeeId} className="hover:bg-[var(--ssa-amber-soft)]/30">
                  <Td>
                    <div className="font-semibold text-[var(--ssa-ink)]">{r.fullName}</div>
                    <div className="text-xs font-mono text-[var(--ssa-ink-muted)]">
                      {r.nik} · {r.division}
                    </div>
                  </Td>
                  <Td numeric className="font-semibold text-[var(--ssa-ink)]">
                    {r.presentDays}d
                  </Td>
                  <Td numeric>
                    {r.lateDays > 0 ? (
                      <Badge variant="warning">
                        {r.lateDays}d ({r.totalLateMinutes}m)
                      </Badge>
                    ) : (
                      <span className="text-xs text-[var(--ssa-ink-muted)]">0</span>
                    )}
                  </Td>
                  <Td numeric className="text-[var(--ssa-ink)]">
                    {r.overtimeHours.toFixed(1)}h
                  </Td>
                  <Td numeric className="text-[var(--ssa-ink)]">
                    {r.approvedLeaveDays}d
                  </Td>
                  <Td numeric>
                    {r.absentDays > 0 ? (
                      <Badge variant="danger">{r.absentDays}d</Badge>
                    ) : (
                      <span className="text-xs text-[var(--ssa-ink-muted)]">0</span>
                    )}
                  </Td>
                  <Td numeric className="font-semibold text-[#166534]">
                    +{formatIdr(r.estimatedSiteAllowance + r.estimatedOvertimePay)}
                  </Td>
                  <Td numeric className="text-[#991B1B]">
                    -{formatIdr(r.estimatedDeduction)}
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
        <TablePaginationBar
          totalItems={filteredRows.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </TableContainer>
    </div>
  );
}
