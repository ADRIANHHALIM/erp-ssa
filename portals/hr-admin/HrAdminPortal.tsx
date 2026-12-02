'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Card, EpcAttendanceRosterIcon, EpcHardHatIcon, EpcRelayAuditIcon, EpcSiteGateIcon } from '@/components/ui';
import { PortalOverviewShell, usePortalOverview } from '../shared/PortalOverviewShell';

export function HrAdminPortal() {
  const stats = usePortalOverview();
  const approvedDivCount = stats?.boqSections
    ? stats.boqSections.filter((s) => s.status === 'APPROVED').length
    : 0;

  return (
    <PortalOverviewShell
      stats={stats}
      highlightSlot={
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card highlighted className="p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3">
              <EpcAttendanceRosterIcon
                size={22}
                className="text-[var(--ssa-orange-text)] shrink-0 mt-0.5"
              />
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-[var(--ssa-orange-text)] font-semibold">
                  HR Central Command · Cross-Division Telemetry
                </p>
                <h3 className="text-base font-bold text-[var(--ssa-ink)] mt-0.5">
                  Monitoring Absensi &amp; Kepatuhan K3 ({stats?.hseExpiringCount ?? 0} Alert HSE)
                </h3>
                <p className="text-xs text-[var(--ssa-ink-muted)] mt-1">
                  Pantau kehadiran lintas 8 divisi di 4 site, kelola pengajuan dokumen/PTW, dan absensi pribadi Anda.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/dashboard/attendance"
                className="min-h-[44px] px-4 py-2 bg-[var(--ssa-orange)] hover:bg-[var(--ssa-orange-hover)] text-[var(--ssa-ink)] font-semibold text-xs rounded-lg inline-flex items-center gap-1.5"
              >
                <EpcAttendanceRosterIcon size={15} />
                <span>Attendance Monitor</span>
              </Link>
              <Link
                href="/dashboard/absence"
                className="min-h-[44px] px-4 py-2 bg-[var(--ssa-surface)] border border-[var(--ssa-border)] hover:border-[var(--ssa-amber)] text-[var(--ssa-ink)] font-semibold text-xs rounded-lg inline-flex items-center gap-1.5"
              >
                <EpcSiteGateIcon size={15} />
                <span>Absence Pribadi</span>
              </Link>
              <Link
                href="/dashboard/employees"
                className="min-h-[44px] px-4 py-2 bg-[var(--ssa-surface)] border border-[var(--ssa-border)] hover:border-[var(--ssa-amber)] text-[var(--ssa-ink)] font-semibold text-xs rounded-lg inline-flex items-center gap-1.5"
              >
                <EpcHardHatIcon size={15} />
                <span>Dokumen HRD &amp; HSE</span>
              </Link>
            </div>
          </Card>

          <Card className="p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3">
              <EpcRelayAuditIcon
                size={22}
                className="text-[var(--ssa-orange-text)] shrink-0 mt-0.5"
              />
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-[var(--ssa-orange-text)] font-semibold">
                  BoQ &amp; DOA Coordination
                </p>
                <h3 className="text-base font-bold text-[var(--ssa-ink)] mt-0.5">
                  {approvedDivCount}/{stats?.boqSections.length || 4} Divisi BoQ Approved ·{' '}
                  {stats?.pendingApprovalPrCount ?? 0} DOA Queue
                </h3>
                <p className="text-xs text-[var(--ssa-ink-muted)] mt-1">
                  Tinjau kelengkapan BoQ divisi serta proses PO standar di bawah batas DOA Rp 500 Juta.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/dashboard/boq"
                className="min-h-[44px] px-4 py-2 bg-[var(--ssa-amber)] hover:bg-[#E88C00] text-[var(--ssa-ink)] font-semibold text-xs rounded-lg inline-flex items-center gap-1.5"
              >
                <span>Buka Multi-Division BoQ</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <Link
                href="/dashboard/procurement"
                className="min-h-[44px] px-4 py-2 bg-[var(--ssa-surface)] border border-[var(--ssa-border)] hover:border-[var(--ssa-amber)] text-[var(--ssa-ink)] font-semibold text-xs rounded-lg inline-flex items-center gap-1.5"
              >
                <span>Procurement &amp; DOA</span>
              </Link>
            </div>
          </Card>
        </div>
      }
    />
  );
}
