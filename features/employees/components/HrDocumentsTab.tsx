'use client';

import React from 'react';
import { CheckCircle2, Cpu, Eye, FileDown, Mail, XCircle } from 'lucide-react';
import { Badge, Button, Card, Table, TableContainer, Td, Th, Thead } from '@/components/ui';
import { formatWibDate } from '@/lib/format';
import type { LeaveRow } from '../types';

const LEAVE_VARIANT: Record<LeaveRow['status'], 'warning' | 'success' | 'danger'> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
};

interface HrDocumentsTabProps {
  leaves: LeaveRow[];
  canApproveLeaves: boolean;
  busyId: string | null;
  onOpenReview: (leave: LeaveRow, decision: 'APPROVED' | 'REJECTED') => void;
  onPreviewPdf: (leave: LeaveRow) => void;
  onPreviewEmail: (leave: LeaveRow) => void;
  onResendEmail: (leave: LeaveRow) => void;
}

export function HrDocumentsTab({
  leaves,
  canApproveLeaves,
  busyId,
  onOpenReview,
  onPreviewPdf,
  onPreviewEmail,
  onResendEmail,
}: HrDocumentsTabProps) {
  if (leaves.length === 0) {
    return (
      <Card className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
        No leave or Permit-to-Work requests submitted yet.
      </Card>
    );
  }

  return (
    <TableContainer label="Leave, PTW & Dokumen HRD">
      <Table>
        <Thead>
          <tr>
            <Th>Employee &amp; Doc No</Th>
            <Th>Type &amp; Dates</Th>
            <Th>Reason &amp; AI Advisory</Th>
            <Th>Status &amp; Email</Th>
            <Th numeric>Actions</Th>
          </tr>
        </Thead>
        <tbody className="divide-y divide-[var(--ssa-border)]">
          {leaves.map((lv) => (
            <tr key={lv.id} className="hover:bg-[var(--ssa-amber-soft)]/50 align-top">
              <Td>
                <span className="font-semibold text-[var(--ssa-ink)] block">
                  {lv.employee.fullName}
                </span>
                <span className="text-xs font-mono text-[var(--ssa-ink-muted)] block">
                  {lv.employee.nik} · {lv.project.code}
                </span>
                {lv.documentNumber && (
                  <span className="mt-1 inline-block text-[11px] font-mono font-semibold text-[var(--ssa-orange-text)]">
                    {lv.documentNumber}
                  </span>
                )}
              </Td>
              <Td>
                <span className="font-mono text-xs font-semibold text-[var(--ssa-ink)] block">
                  {lv.leaveType}
                </span>
                <span className="text-xs font-mono text-[var(--ssa-ink-muted)] tabular-nums">
                  {formatWibDate(lv.startDate)} s/d {formatWibDate(lv.endDate)}
                </span>
              </Td>
              <Td className="max-w-md">
                <p className="text-xs text-[var(--ssa-ink)]">{lv.reason}</p>
                {lv.aiRecommendation && (
                  <p className="mt-1 text-xs font-mono text-[var(--ssa-orange-text)] flex items-center gap-1">
                    <Cpu size={12} aria-hidden="true" />
                    <span>n8n AI: {lv.aiRecommendation}</span>
                  </p>
                )}
                {lv.reviewNotes && (
                  <p className="mt-1 text-xs text-[var(--ssa-ink-muted)]">
                    Catatan: {lv.reviewNotes}
                  </p>
                )}
              </Td>
              <Td>
                <div className="flex flex-col gap-1.5 items-start">
                  <Badge variant={LEAVE_VARIANT[lv.status]}>{lv.status}</Badge>
                  {lv.emailStatus && lv.emailStatus !== 'NOT_SENT' && (
                    <Badge
                      variant={
                        lv.emailStatus === 'FAILED'
                          ? 'danger'
                          : lv.emailStatus === 'SIMULATED_LOCAL'
                          ? 'sage'
                          : 'success'
                      }
                    >
                      {lv.emailStatus === 'SENT_SMTP'
                        ? 'Email Terkirim (SMTP)'
                        : lv.emailStatus === 'SENT_MAILPIT'
                        ? 'Email Terkirim (Mailpit)'
                        : lv.emailStatus === 'SIMULATED_LOCAL'
                        ? 'Email Logged (Local)'
                        : 'Email Gagal'}
                    </Badge>
                  )}
                </div>
              </Td>
              <Td numeric>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {canApproveLeaves && lv.status === 'PENDING' && (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busyId !== null}
                        onClick={() => onOpenReview(lv, 'APPROVED')}
                        className="min-h-[44px]"
                      >
                        <CheckCircle2 size={14} aria-hidden="true" /> Approve &amp; Email
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={busyId !== null}
                        onClick={() => onOpenReview(lv, 'REJECTED')}
                        className="min-h-[44px]"
                      >
                        <XCircle size={14} aria-hidden="true" /> Reject
                      </Button>
                    </>
                  )}

                  {lv.status === 'APPROVED' && (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => onPreviewPdf(lv)}
                        className="min-h-[44px]"
                      >
                        <Eye size={14} aria-hidden="true" />
                        <span>Lihat PDF</span>
                      </Button>
                      <a
                        href={`/api/hr/leaves/${lv.id}/pdf`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface)] text-xs font-semibold text-[var(--ssa-orange-text)] hover:border-[var(--ssa-amber)]"
                      >
                        <FileDown size={14} aria-hidden="true" />
                        <span>Unduh</span>
                      </a>
                    </>
                  )}

                  {lv.status !== 'PENDING' && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onPreviewEmail(lv)}
                      className="min-h-[44px]"
                    >
                      <Eye size={14} aria-hidden="true" />
                      <span>Lihat Email</span>
                    </Button>
                  )}

                  {canApproveLeaves && lv.status !== 'PENDING' && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId !== null}
                      onClick={() => onResendEmail(lv)}
                      className="min-h-[44px]"
                    >
                      <Mail size={14} aria-hidden="true" />
                      <span>{busyId === `resend-${lv.id}` ? 'Mengirim...' : 'Kirim Ulang'}</span>
                    </Button>
                  )}
                </div>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableContainer>
  );
}
