'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Card, EpcBoqDraftingIcon } from '@/components/ui';
import { PortalOverviewShell, usePortalOverview } from '../shared/PortalOverviewShell';

export function EstimatorPortal() {
  const stats = usePortalOverview();
  const approvedDivCount = stats?.boqSections
    ? stats.boqSections.filter((s) => s.status === 'APPROVED').length
    : 0;

  return (
    <PortalOverviewShell
      stats={stats}
      highlightSlot={
        <Card highlighted className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <EpcBoqDraftingIcon
              size={22}
              className="text-[var(--ssa-orange-text)] shrink-0 mt-0.5"
            />
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-[var(--ssa-orange-text)] font-semibold">
                Proposal &amp; Cost Control Workbench
              </p>
              <h3 className="text-base font-bold text-[var(--ssa-ink)] mt-0.5">
                4-Division BoQ Consolidation ({approvedDivCount}/{stats?.boqSections.length || 4} Approved)
              </h3>
              <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5">
                Sinkronkan indeks BPS regional, jalankan AI Price Auditor, dan ekspor Master BoQ PDF.
              </p>
            </div>
          </div>
          <Link
            href="/dashboard/boq"
            className="min-h-[44px] px-5 py-2.5 bg-[var(--ssa-orange)] hover:bg-[var(--ssa-orange-hover)] text-[var(--ssa-ink)] font-semibold text-sm rounded-lg inline-flex items-center justify-center gap-2 shrink-0"
          >
            <span>Buka Workspace BoQ &amp; BPS</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Card>
      }
    />
  );
}
