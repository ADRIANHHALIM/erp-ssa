'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, Plus, XCircle } from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { formatIdr } from '@/lib/format';
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  Select,
  Table,
  TableContainer,
  Td,
  Textarea,
  Th,
  Thead,
} from '@/components/ui';
import type { ExpenseClaimRow } from '../types';

interface ExpenseClaimsTabProps {
  myClaims: ExpenseClaimRow[];
  isPrivileged: boolean;
  onRefreshSummary: () => void;
}

export function ExpenseClaimsTab({
  myClaims,
  isPrivileged,
  onRefreshSummary,
}: ExpenseClaimsTabProps) {
  const { wibDate, wibYear } = useERP();
  const [scope, setScope] = useState<'self' | 'all'>('self');
  const [allClaims, setAllClaims] = useState<ExpenseClaimRow[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [category, setCategory] = useState<
    | 'SITE_TRANSPORT'
    | 'PER_DIEM'
    | 'OVERTIME_MEAL'
    | 'SAFETY_GEAR'
    | 'VENDOR_TRAVEL'
    | 'MEDICAL_REIMBURSE'
  >('SITE_TRANSPORT');
  const [expenseDate, setExpenseDate] = useState(wibDate);
  const [amount, setAmount] = useState('250000');
  const [receiptRef, setReceiptRef] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadAllClaims = useCallback(async () => {
    if (!isPrivileged || scope !== 'all') return;
    const res = await fetch('/api/hr/expenses?scope=all', { credentials: 'include' });
    if (res.ok) {
      const data = await res.json();
      setAllClaims(data.claims ?? []);
    }
  }, [isPrivileged, scope]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAllClaims();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadAllClaims]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/hr/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          category,
          expenseDate,
          amount: Number(amount),
          receiptRef: receiptRef.trim() || null,
          description: description.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal mengajukan klaim reimburse.');
        return;
      }
      setModalOpen(false);
      setDescription('');
      setReceiptRef('');
      onRefreshSummary();
      await loadAllClaims();
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (id: string, decision: 'APPROVED' | 'PAID' | 'REJECTED') => {
    setBusyId(id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/hr/expenses/${id}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          decision,
          reviewNotes: `Status diperbarui menjadi ${decision} oleh HR/Director.`,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setErrorMsg(body.error ?? 'Gagal memproses klaim.');
        return;
      }
      onRefreshSummary();
      await loadAllClaims();
    } finally {
      setBusyId(null);
    }
  };

  const rows = scope === 'all' && isPrivileged ? allClaims : myClaims;

  return (
    <Card className="overflow-hidden">
      <div className="p-5 border-b border-[var(--ssa-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[var(--ssa-ink)]">
            Klaim Reimburse, Per Diem &amp; Operasional Site
          </h3>
          <p className="text-xs text-[var(--ssa-ink-muted)]">
            {scope === 'all'
              ? 'Antrean persetujuan reimburse seluruh 52 karyawan PT SSA.'
              : 'Daftar pengajuan reimburse pribadi Anda beserta status pencairan.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isPrivileged && (
            <div className="inline-flex rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-subtle)] p-0.5">
              <button
                type="button"
                onClick={() => setScope('self')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  scope === 'self'
                    ? 'bg-[var(--ssa-amber)] text-[var(--ssa-ink)]'
                    : 'text-[var(--ssa-ink-muted)]'
                }`}
              >
                Klaim Saya
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  scope === 'all'
                    ? 'bg-[var(--ssa-amber)] text-[var(--ssa-ink)]'
                    : 'text-[var(--ssa-ink-muted)]'
                }`}
              >
                Approval Semua (HR/Dir)
              </button>
            </div>
          )}

          <Button variant="primary" onClick={() => setModalOpen(true)}>
            <Plus size={15} aria-hidden="true" />
            <span>Ajukan Reimburse</span>
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4">
          <Alert variant="danger">{errorMsg}</Alert>
        </div>
      )}

      <TableContainer label="Daftar Klaim Reimburse" className="border-0 rounded-none">
        <Table>
          <Thead>
            <tr>
              <Th>Nomor &amp; Tanggal</Th>
              {scope === 'all' && <Th>Karyawan</Th>}
              <Th>Kategori</Th>
              <Th>Deskripsi</Th>
              <Th numeric>Nominal</Th>
              <Th>Status</Th>
              {scope === 'all' && <Th className="text-right">Aksi HR/Dir</Th>}
            </tr>
          </Thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <Td colSpan={scope === 'all' ? 7 : 5} className="text-center py-8 text-[var(--ssa-ink-muted)]">
                  Belum ada klaim reimburse.
                </Td>
              </tr>
            ) : (
              rows.map((c) => (
                <tr key={c.id} className="hover:bg-[var(--ssa-amber-soft)]/30">
                  <Td>
                    <div className="font-mono text-xs font-bold text-[var(--ssa-ink)]">
                      {c.claimNumber}
                    </div>
                    <div className="text-xs font-mono text-[var(--ssa-ink-muted)]">
                      {c.expenseDate.slice(0, 10)}
                    </div>
                  </Td>
                  {scope === 'all' && (
                    <Td>
                      <div className="font-semibold text-[var(--ssa-ink)]">
                        {c.employee?.fullName ?? '-'}
                      </div>
                      <div className="text-xs font-mono text-[var(--ssa-ink-muted)]">
                        {c.employee?.nik ?? '-'}
                      </div>
                    </Td>
                  )}
                  <Td>
                    <Badge variant="lemon">{c.category}</Badge>
                  </Td>
                  <Td className="text-xs text-[var(--ssa-ink)] max-w-xs">
                    <div>{c.description}</div>
                    {c.receiptRef && (
                      <span className="font-mono text-[11px] text-[var(--ssa-ink-muted)]">
                        Ref: {c.receiptRef}
                      </span>
                    )}
                  </Td>
                  <Td numeric className="font-bold text-[var(--ssa-ink)]">
                    {formatIdr(c.amount)}
                  </Td>
                  <Td>
                    <Badge
                      variant={
                        c.status === 'PAID' || c.status === 'APPROVED'
                          ? 'success'
                          : c.status === 'REJECTED'
                          ? 'danger'
                          : 'warning'
                      }
                    >
                      {c.status}
                    </Badge>
                  </Td>
                  {scope === 'all' && (
                    <Td className="text-right">
                      {c.status === 'PENDING' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={busyId !== null}
                            onClick={() => handleReview(c.id, 'PAID')}
                          >
                            <CheckCircle2 size={13} aria-hidden="true" />
                            <span>Bayar</span>
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={busyId !== null}
                            onClick={() => handleReview(c.id, 'REJECTED')}
                          >
                            <XCircle size={13} aria-hidden="true" />
                            <span>Tolak</span>
                          </Button>
                        </div>
                      ) : c.status === 'APPROVED' ? (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busyId !== null}
                          onClick={() => handleReview(c.id, 'PAID')}
                        >
                          Mark Paid
                        </Button>
                      ) : (
                        <span className="text-xs font-mono text-[var(--ssa-ink-muted)]">
                          {c.reviewedBy?.fullName ?? '-'}
                        </span>
                      )}
                    </Td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </Table>
      </TableContainer>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Ajukan Reimburse / Per Diem"
        subtitle="Klaim akan ditinjau oleh HR Admin / Director."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field id="exp-cat" label="Kategori">
              <Select
                id="exp-cat"
                value={category}
                onChange={(e) =>
                  setCategory(
                    e.target.value as
                      | 'SITE_TRANSPORT'
                      | 'PER_DIEM'
                      | 'OVERTIME_MEAL'
                      | 'SAFETY_GEAR'
                      | 'VENDOR_TRAVEL'
                      | 'MEDICAL_REIMBURSE'
                  )
                }
              >
                <option value="SITE_TRANSPORT">Transportasi Site</option>
                <option value="PER_DIEM">Uang Saku / Per Diem</option>
                <option value="OVERTIME_MEAL">Uang Makan Lembur</option>
                <option value="SAFETY_GEAR">Perlengkapan APD / K3</option>
                <option value="VENDOR_TRAVEL">Perjalanan Dinas Vendor</option>
                <option value="MEDICAL_REIMBURSE">Reimburse Kesehatan</option>
              </Select>
            </Field>
            <Field id="exp-date" label="Tanggal Pengeluaran">
              <Input
                id="exp-date"
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                required
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field id="exp-amount" label="Nominal (IDR)">
              <Input
                id="exp-amount"
                type="number"
                min={1000}
                max={50000000}
                step={1000}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </Field>
            <Field id="exp-ref" label="Nomor Kwitansi / Nota (Opsional)">
              <Input
                id="exp-ref"
                value={receiptRef}
                onChange={(e) => setReceiptRef(e.target.value)}
                placeholder={`INV-${wibYear}-8812`}
              />
            </Field>
          </div>

          <Field id="exp-desc" label="Keterangan Pengeluaran">
            <Textarea
              id="exp-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Tiket perjalanan & transport lokal inspeksi fabrikasi Batang."
              required
            />
          </Field>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Kirim Klaim
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
