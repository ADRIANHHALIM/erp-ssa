'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Card, EpcHardHatIcon, EpcPayslipVaultIcon, EpcSiteGateIcon } from '@/components/ui';
import { PortalOverviewShell, usePortalOverview } from '../shared/PortalOverviewShell';

export function SiteWorkerPortal() {
  const stats = usePortalOverview();

  return (
    <PortalOverviewShell
      stats={stats}
      showKpiGrid={false}
      highlightSlot={
        <Card highlighted className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <EpcSiteGateIcon
              size={22}
              className="text-[var(--ssa-orange-text)] shrink-0 mt-0.5"
            />
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-[var(--ssa-orange-text)] font-semibold">
                Field Operations · GPS Absence &amp; HSE Gate
              </p>
              <h3 className="text-base font-bold text-[var(--ssa-ink)] mt-0.5">
                Check-In Lapangan, Sertifikat K3 &amp; Slip Gaji Elektronik
              </h3>
              <p className="text-xs text-[var(--ssa-ink-muted)] mt-1">
                Lakukan check-in GPS &amp; face liveness di site aktif atau unduh slip gaji dan dokumen PTW Anda.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Link
              href="/dashboard/absence"
              className="min-h-[44px] px-5 py-2.5 bg-[var(--ssa-orange)] hover:bg-[var(--ssa-orange-hover)] text-[var(--ssa-ink)] font-semibold text-sm rounded-lg inline-flex items-center gap-2"
            >
              <EpcSiteGateIcon size={16} />
              <span>Buka Absence Check-In</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link
              href="/dashboard/employees"
              className="min-h-[44px] px-4 py-2.5 bg-[var(--ssa-surface)] border border-[var(--ssa-border)] hover:border-[var(--ssa-amber)] text-[var(--ssa-ink)] font-semibold text-sm rounded-lg inline-flex items-center gap-1.5"
            >
              <EpcHardHatIcon size={16} />
              <span>HSE &amp; PTW</span>
            </Link>
            <Link
              href="/dashboard/payroll"
              className="min-h-[44px] px-4 py-2.5 bg-[var(--ssa-surface)] border border-[var(--ssa-border)] hover:border-[var(--ssa-amber)] text-[var(--ssa-ink)] font-semibold text-sm rounded-lg inline-flex items-center gap-1.5"
            >
              <EpcPayslipVaultIcon size={16} />
              <span>Slip Gaji</span>
            </Link>
          </div>
        </Card>
      }
    />
  );
}
