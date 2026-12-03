'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Table,
  TableContainer,
  Td,
  Th,
  Thead,
} from '@/components/ui';
import type { AttendanceCorrectionItem } from '../types';

export function AttendanceCorrectionsTab() {
  const [corrections, setCorrections] = useState<AttendanceCorrectionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadCorrections = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/attendance/corrections', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setCorrections(data.corrections ?? []);
      }
    } catch {
      setErrorMsg('Gagal memuat pengajuan koreksi & lembur.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCorrections();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadCorrections]);

  const handleReview = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setBusyId(id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/attendance/corrections/${id}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          decision,
          reviewNotes:
            decision === 'APPROVED'
              ? 'Disetujui HR Admin untuk perhitungan rekap & payroll.'
              : 'Ditolak oleh HR Admin.',
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setErrorMsg(body.error ?? 'Gagal memproses keputusan koreksi.');
        return;
      }
      await loadCorrections();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

      <TableContainer label="Antrean Persetujuan Koreksi & Klaim Lembur">
        <Table>
          <Thead>
            <tr>
              <Th>Karyawan &amp; Tanggal</Th>
              <Th>Jenis Koreksi</Th>
              <Th numeric>Lembur (Menit)</Th>
              <Th>Alasan Lapangan</Th>
              <Th>Status</Th>
              <Th className="text-right">Aksi HR</Th>
            </tr>
          </Thead>
          <tbody>
            {loading ? (
              <tr>
                <Td colSpan={6} className="text-center py-8 text-[var(--ssa-ink-muted)]">
                  Memuat antrean koreksi absensi...
                </Td>
              </tr>
            ) : corrections.length === 0 ? (
              <tr>
                <Td colSpan={6} className="text-center py-8 text-[var(--ssa-ink-muted)]">
                  Belum ada pengajuan koreksi atau klaim lembur.
                </Td>
              </tr>
            ) : (
              corrections.map((corr) => (
                <tr key={corr.id} className="hover:bg-[var(--ssa-amber-soft)]/30">
                  <Td>
                    <div className="font-semibold text-[var(--ssa-ink)]">
                      {corr.employee.fullName}
                    </div>
                    <div className="text-xs font-mono text-[var(--ssa-ink-muted)]">
                      {corr.employee.nik} · {corr.workDate.slice(0, 10)}
                    </div>
                  </Td>
                  <Td>
                    <Badge variant="lemon">{corr.correctionType}</Badge>
                  </Td>
                  <Td numeric className="font-mono text-[var(--ssa-ink)]">
                    {corr.requestedOvertimeMinutes}m
                  </Td>
                  <Td className="text-xs text-[var(--ssa-ink)] max-w-xs">{corr.reason}</Td>
                  <Td>
                    <Badge
                      variant={
                        corr.status === 'APPROVED'
                          ? 'success'
                          : corr.status === 'REJECTED'
                          ? 'danger'
                          : 'warning'
                      }
                    >
                      {corr.status}
                    </Badge>
                  </Td>
                  <Td className="text-right">
                    {corr.status === 'PENDING' ? (
                      <div className="inline-flex items-center gap-2">
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busyId !== null}
                          onClick={() => handleReview(corr.id, 'APPROVED')}
                        >
                          <CheckCircle2 size={13} aria-hidden="true" />
                          <span>Approve</span>
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={busyId !== null}
                          onClick={() => handleReview(corr.id, 'REJECTED')}
                        >
                          <XCircle size={13} aria-hidden="true" />
                          <span>Reject</span>
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs font-mono text-[var(--ssa-ink-muted)]">
                        {corr.reviewedBy?.fullName ?? 'Reviewed'}
                      </span>
                    )}
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
      </TableContainer>
    </div>
  );
}
