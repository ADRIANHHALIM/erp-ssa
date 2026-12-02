'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Card, EpcBoqDraftingIcon, EpcRelayAuditIcon } from '@/components/ui';
import { PortalOverviewShell, usePortalOverview } from '../shared/PortalOverviewShell';

export function DirectorPortal() {
  const stats = usePortalOverview();
  const approvedDivCount = stats?.boqSections
    ? stats.boqSections.filter((s) => s.status === 'APPROVED').length
    : 0;

  return (
    <PortalOverviewShell
      stats={stats}
      highlightSlot={
        stats && stats.pendingApprovalPrCount > 0 ? (
          <Card highlighted className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <EpcRelayAuditIcon
                size={22}
                className="text-[var(--ssa-orange-text)] shrink-0 mt-0.5"
              />
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-[var(--ssa-orange-text)] font-semibold">
                  Delegation of Authority (DOA) Queue
                </p>
                <h3 className="text-base font-bold text-[var(--ssa-ink)] mt-0.5">
                  {stats.pendingApprovalPrCount} Pengajuan Pemenang PO Menunggu Approval
                </h3>
                <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5">
                  PO bernilai &gt;= Rp 500 Juta wajib mendapat persetujuan Project Director. Status BoQ:{' '}
                  {approvedDivCount}/{stats.boqSections.length || 4} divisi disetujui.
                </p>
              </div>
            </div>
            <Link
              href="/dashboard/procurement"
              className="min-h-[44px] px-5 py-2.5 bg-[var(--ssa-orange)] hover:bg-[var(--ssa-orange-hover)] text-[var(--ssa-ink)] font-semibold text-sm rounded-lg inline-flex items-center justify-center gap-2 shrink-0"
            >
              <span>Review DOA Procurement</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Card>
        ) : (
          <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <EpcBoqDraftingIcon
                size={22}
                className="text-[var(--ssa-orange-text)] shrink-0 mt-0.5"
              />
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-[var(--ssa-orange-text)] font-semibold">
                  Executive Sign-Off &amp; Governance
                </p>
                <h3 className="text-base font-bold text-[var(--ssa-ink)] mt-0.5">
                  Master BoQ Status: {approvedDivCount}/{stats?.boqSections.length || 4} Divisi Approved
                </h3>
                <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5">
                  Seluruh persetujuan DOA PO saat ini sudah tertangani. Pantau progres Master BoQ dan audit HITL.
                </p>
              </div>
            </div>
            <Link
              href="/dashboard/boq"
              className="min-h-[44px] px-5 py-2.5 bg-[var(--ssa-amber)] hover:bg-[#E88C00] text-[var(--ssa-ink)] font-semibold text-sm rounded-lg inline-flex items-center justify-center gap-2 shrink-0"
            >
              <span>Tinjau Master BoQ</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Card>
        )
      }
    />
  );
}
