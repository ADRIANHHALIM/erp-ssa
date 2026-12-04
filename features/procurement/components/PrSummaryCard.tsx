'use client';

import React from 'react';
import { CheckCircle2, Lock, Plus, XCircle } from 'lucide-react';
import { formatIdr, formatWibTimestamp } from '@/lib/format';
import { Badge, Button } from '@/components/ui';
import { PR_STATUS_VARIANT, PurchaseRequestRow, VendorQuoteRow } from '../types';

interface PrSummaryCardProps {
  pr: PurchaseRequestRow;
  selectedQuote: VendorQuoteRow | null;
  userRole?: string;
  canManageQuotes: boolean;
  isApproverRole: boolean;
  busyId: string | null;
  onAddQuote: (pr: PurchaseRequestRow) => void;
  onOpenDecision: (pr: PurchaseRequestRow, decision: 'APPROVE' | 'REJECT') => void;
}

export function PrSummaryCard({
  pr,
  selectedQuote,
  userRole,
  canManageQuotes,
  isApproverRole,
  busyId,
  onAddQuote,
  onOpenDecision,
}: PrSummaryCardProps) {
  const isExecTier = pr.approvalTier === 'EXECUTIVE_OVER_500M';
  const canApproveThisPr =
    userRole === 'DIRECTOR' || (userRole === 'HR_ADMIN' && !isExecTier);
  const canBidOrRebid = pr.status === 'OPEN_BIDDING' || pr.status === 'REJECTED';

  return (
    <>
      <div className="p-5 border-b border-[var(--ssa-border)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <Badge variant="olive">{pr.prNumber}</Badge>
            <Badge variant={PR_STATUS_VARIANT[pr.status]}>{pr.status}</Badge>
            {pr.approvalTier && (
              <Badge variant={isExecTier ? 'olive' : 'sage'}>
                {isExecTier ? 'DOA: EXECUTIVE (>= Rp 500 Jt)' : 'DOA: STANDARD (< Rp 500 Jt)'}
              </Badge>
            )}
            <span className="text-xs font-mono text-[var(--ssa-ink-muted)]">
              {pr.project.code}
            </span>
          </div>
          <h3 className="text-base font-bold text-[var(--ssa-ink)] mt-2">{pr.title}</h3>
          {pr.boqHeader && (
            <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5">
              Source BoQ: {pr.boqHeader.title} (v{pr.boqHeader.version})
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="bg-[var(--ssa-amber-soft)] border border-[var(--ssa-amber-border)] rounded-lg px-4 py-2 text-right">
            <span className="block text-[11px] font-medium text-[var(--ssa-ink-muted)]">
              BoQ Budget Ceiling
            </span>
            <span className="text-base font-bold text-[var(--ssa-ink)] font-mono tabular-nums">
              {formatIdr(pr.totalEstimate)}
            </span>
          </div>

          {canManageQuotes && canBidOrRebid && (
            <Button variant="primary" onClick={() => onAddQuote(pr)}>
              <Plus size={16} aria-hidden="true" />
              <span>Add Vendor Quote</span>
            </Button>
          )}
        </div>
      </div>

      {pr.status === 'PENDING_APPROVAL' && selectedQuote && (
        <div className="px-5 py-4 bg-[var(--ssa-amber)]/35 border-b border-[var(--ssa-amber)] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono font-bold uppercase text-[var(--ssa-orange-text)]">
              Menunggu Persetujuan DOA · Diajukan oleh{' '}
              {pr.requestedBy?.fullName ?? 'Procurement'}
            </p>
            <p className="text-sm font-semibold text-[var(--ssa-ink)] mt-0.5">
              Kandidat Pemenang: {selectedQuote.supplier.name} (
              <span className="font-mono tabular-nums">
                {formatIdr(selectedQuote.quotedAmount)}
              </span>
              )
            </p>
            {isExecTier && userRole === 'HR_ADMIN' && (
              <p className="text-xs text-[var(--ssa-danger)] font-semibold mt-1 flex items-center gap-1.5">
                <Lock size={13} aria-hidden="true" />
                <span>
                  DOA Guard: PO &gt;= Rp 500 Juta wajib disetujui Project Director (DIRECTOR).
                </span>
              </p>
            )}
          </div>

          {isApproverRole && (
            <div className="flex flex-wrap items-center gap-2">
              {canApproveThisPr ? (
                <>
                  <Button
                    variant="primary"
                    disabled={busyId !== null}
                    onClick={() => onOpenDecision(pr, 'APPROVE')}
                  >
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <span>Approve PO</span>
                  </Button>
                  <Button
                    variant="danger"
                    disabled={busyId !== null}
                    onClick={() => onOpenDecision(pr, 'REJECT')}
                  >
                    <XCircle size={15} aria-hidden="true" />
                    <span>Reject PO</span>
                  </Button>
                </>
              ) : (
                <Badge variant="neutral" className="py-2">
                  <Lock size={13} aria-hidden="true" /> Director Approval Only
                </Badge>
              )}
            </div>
          )}
        </div>
      )}

      {(pr.status === 'PO_ISSUED' || pr.status === 'REJECTED') && pr.approvedBy && (
        <div className="px-5 py-3 bg-[var(--ssa-amber-soft)] border-b border-[var(--ssa-border)] text-xs flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[var(--ssa-ink)]">
            {pr.status === 'PO_ISSUED' ? 'PO Approved by' : 'PO Rejected by'}{' '}
            <strong>{pr.approvedBy.fullName}</strong> ({pr.approvedBy.role})
            {pr.approvedAt ? ` · ${formatWibTimestamp(pr.approvedAt)}` : ''}
          </span>
          {pr.approvalNotes && (
            <span className="text-[var(--ssa-ink-muted)]">Note: {pr.approvalNotes}</span>
          )}
        </div>
      )}
    </>
  );
}
