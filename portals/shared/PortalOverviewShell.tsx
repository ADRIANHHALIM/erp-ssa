'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowRight, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { BoqDivision, DivisionSubmissionStatus } from '@prisma/client';
import { useERP } from '@/lib/erpContext';
import { SSA_PORTAL_META, SSA_ROLE_LABELS } from '@/lib/businessModules';
import { formatIdr } from '@/lib/format';
import {
  Badge,
  Card,
  EPC_NAV_ICON_MAP,
  EpcBeaconBellIcon,
  EpcBoqDraftingIcon,
  EpcCommandIcon,
  EpcCraneHookIcon,
  EpcFinanceLedgerIcon,
  EpcHardHatIcon,
  EpcRelayAuditIcon,
  EpcSitePinIcon,
  StatCard,
} from '@/components/ui';

export interface OverviewBoqSection {
  id: string;
  division: BoqDivision;
  assignedRole: string;
  status: DivisionSubmissionStatus;
  sectionTotal: number;
}

export interface OverviewStats {
  activeProjectsCount: number;
  totalBoqCount: number;
  totalBoqValue: number;
  openPrCount: number;
  pendingApprovalPrCount: number;
  issuedPoCount: number;
  totalEmployeesCount: number;
  hseExpiringCount: number;
  pendingOutboxCount: number;
  boqSections: OverviewBoqSection[];
}

export function usePortalOverview(): OverviewStats | null {
  const { activeProjectId } = useERP();
  const [stats, setStats] = useState<OverviewStats | null>(null);

  useEffect(() => {
    if (!activeProjectId) return;
    let cancelled = false;

    fetch(`/api/overview?projectId=${encodeURIComponent(activeProjectId)}`, {
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.overview) {
          setStats(data.overview);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeProjectId]);

  return stats;
}

interface PortalOverviewShellProps {
  stats: OverviewStats | null;
  highlightSlot?: React.ReactNode;
  showKpiGrid?: boolean;
}

export function PortalOverviewShell({
  stats,
  highlightSlot,
  showKpiGrid = true,
}: PortalOverviewShellProps) {
  const {
    user,
    authStatus,
    activeProject,
    visibleModules,
    notifications,
    markNotificationRead,
  } = useERP();

  if (authStatus !== 'authenticated' || !user) {
    return (
      <Card className="p-6 space-y-3" aria-busy="true">
        <div className="h-5 w-44 rounded-lg bg-[#E2E8F0] animate-pulse" />
        <div className="h-7 w-72 rounded-lg bg-[#E2E8F0] animate-pulse" />
      </Card>
    );
  }

  const portalMeta = SSA_PORTAL_META[user.role];
  const unreadNotifs = notifications.filter((n) => !n.isRead);
  const approvedDivCount = stats?.boqSections
    ? stats.boqSections.filter((s) => s.status === 'APPROVED').length
    : 0;

  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="olive">
                {portalMeta ? portalMeta.portalName : 'PT SSA Operations Portal'}
              </Badge>
              {user && (
                <span className="font-mono text-xs text-[var(--ssa-ink-muted)]">
                  Role: {SSA_ROLE_LABELS[user.role]}
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[var(--ssa-ink)] mt-2">
              {`Selamat datang, ${user.fullName}`}
            </h2>
            {portalMeta && (
              <p className="text-sm text-[var(--ssa-ink-muted)] mt-1">{portalMeta.focusSummary}</p>
            )}
            <div className="mt-3">
              <Link
                href="/dashboard/finance"
                className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[var(--ssa-amber-border)] bg-[var(--ssa-amber-soft)] hover:bg-[var(--ssa-amber)] text-xs font-semibold text-[var(--ssa-ink)] inline-flex items-center gap-1.5"
              >
                <EpcFinanceLedgerIcon size={15} className="text-[var(--ssa-orange-text)]" />
                <span>My Finance &amp; Slip Gaji (YTD)</span>
              </Link>
            </div>
          </div>

          {activeProject && (
            <div className="bg-[var(--ssa-amber-soft)] border border-[var(--ssa-amber-border)] rounded-lg px-4 py-3 text-sm shrink-0">
              <div className="flex items-center gap-2 font-mono text-xs text-[var(--ssa-orange-text)] font-bold tabular-nums">
                <EpcSitePinIcon size={15} />
                <span>{activeProject.code}</span>
              </div>
              <p className="font-semibold text-[var(--ssa-ink)] mt-0.5">{activeProject.name}</p>
              <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5">
                Region: {activeProject.region.name} · Geofence{' '}
                <span className="tabular-nums">{activeProject.geofenceRadiusM}m</span>
              </p>
            </div>
          )}
        </div>
      </Card>

      {unreadNotifs.length > 0 && (
        <div
          role="region"
          aria-label="Unread notifications"
          className="bg-[var(--ssa-amber)]/65 border border-[var(--ssa-amber)] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <EpcBeaconBellIcon
              size={20}
              className="text-[var(--ssa-orange-text)] shrink-0 mt-0.5"
            />
            <div>
              <p className="text-sm font-bold text-[var(--ssa-ink)]">
                {unreadNotifs[0].title}
                {unreadNotifs.length > 1 ? ` (+${unreadNotifs.length - 1} notifikasi lain)` : ''}
              </p>
              <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5">
                {unreadNotifs[0].message}
              </p>
            </div>
          </div>
          <Link
            href={unreadNotifs[0].actionUrl}
            onClick={() => markNotificationRead(unreadNotifs[0].id)}
            className="min-h-[44px] px-4 py-2 bg-[var(--ssa-orange)] hover:bg-[var(--ssa-orange-hover)] text-[var(--ssa-ink)] text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 shrink-0"
          >
            <span>Tindak Lanjuti</span>
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      )}

      {highlightSlot}

      {showKpiGrid && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <StatCard
            title="Master BoQ Value"
            icon={<EpcBoqDraftingIcon size={18} />}
            value={stats ? formatIdr(stats.totalBoqValue) : '...'}
            caption={
              stats ? (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 size={13} className="text-[#166534]" aria-hidden="true" />
                  <span>
                    {approvedDivCount}/{stats.boqSections.length || 4} Divisi Approved
                  </span>
                </span>
              ) : (
                'Loading...'
              )
            }
          />

          <StatCard
            title="Procurement Pipeline"
            icon={<EpcCraneHookIcon size={18} />}
            value={stats ? `${stats.openPrCount} Open PR` : '...'}
            caption={
              stats
                ? `${stats.pendingApprovalPrCount} Pending DOA · ${stats.issuedPoCount} PO Issued`
                : 'Loading...'
            }
          />

          <StatCard
            title="Assigned Workforce & HSE"
            icon={<EpcHardHatIcon size={18} />}
            value={stats ? `${stats.totalEmployeesCount} Personnel` : '...'}
            caption={
              stats && stats.hseExpiringCount > 0 ? (
                <span className="text-[var(--ssa-danger)] font-semibold inline-flex items-center gap-1">
                  <AlertTriangle size={13} aria-hidden="true" />
                  {stats.hseExpiringCount} HSE cert expiring/expired
                </span>
              ) : (
                <span>All HSE certs compliant</span>
              )
            }
          />

          <StatCard
            title="Webhook Outbox Queue"
            icon={<EpcRelayAuditIcon size={18} />}
            value={stats ? `${stats.pendingOutboxCount} Pending` : '...'}
            caption="HMAC-SHA256 dispatcher & HITL queue"
          />
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleModules
          .filter((m) => m.id !== 'overview')
          .map((mod) => {
            const ModIcon = EPC_NAV_ICON_MAP[mod.iconName] ?? EpcCommandIcon;
            return (
              <Link
                key={mod.id}
                href={mod.href}
                className="bg-[var(--ssa-surface)] border border-[var(--ssa-border)] hover:border-[var(--ssa-orange)] rounded-xl p-5 flex flex-col justify-between transition-colors group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-[var(--ssa-amber-soft)] text-[var(--ssa-orange-text)] flex items-center justify-center shrink-0">
                        <ModIcon size={18} />
                      </span>
                      <h3 className="text-base font-semibold text-[var(--ssa-ink)] group-hover:text-[var(--ssa-orange-text)] transition-colors truncate">
                        {mod.label}
                      </h3>
                    </div>
                    {mod.badge && <Badge variant="sage">{mod.badge}</Badge>}
                  </div>
                  <p className="text-sm text-[var(--ssa-ink-muted)] mt-2.5">{mod.shortDesc}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-[var(--ssa-border)] flex items-center justify-between text-xs font-semibold text-[var(--ssa-orange-text)]">
                  <span>Open Module</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </div>
              </Link>
            );
          })}
      </div>
    </div>
  );
}
