'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { BOQ_DIVISION_MAP, SSA_PORTAL_META, SSA_ROLE_LABELS } from '@/lib/businessModules';
import { formatIdr } from '@/lib/format';
import type { BoqDivision, DivisionSubmissionStatus } from '@prisma/client';
import {
  Badge,
  Card,
  EPC_NAV_ICON_MAP,
  EpcBeaconBellIcon,
  EpcBoqDraftingIcon,
  EpcCommandIcon,
  EpcCraneHookIcon,
  EpcHardHatIcon,
  EpcRelayAuditIcon,
  EpcSitePinIcon,
  StatCard,
} from '@/components/ui';

interface OverviewBoqSection {
  id: string;
  division: BoqDivision;
  assignedRole: string;
  status: DivisionSubmissionStatus;
  sectionTotal: number;
}

interface OverviewStats {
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

export default function DashboardPage() {
  const {
    user,
    activeProject,
    activeProjectId,
    visibleModules,
    notifications,
    markNotificationRead,
    loading,
  } = useERP();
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

  const portalMeta = user ? SSA_PORTAL_META[user.role] : null;
  const unreadNotifs = notifications.filter((n) => !n.isRead);
  const myDivisionSection =
    user && stats?.boqSections
      ? stats.boqSections.find((s) => s.assignedRole === user.role) ?? null
      : null;

  const approvedDivCount = stats?.boqSections
    ? stats.boqSections.filter((s) => s.status === 'APPROVED').length
    : 0;

  return (
    <div className="space-y-6">
      <Card className="p-6">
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
            <h2 className="text-2xl font-bold text-[var(--ssa-ink)] mt-2">
              {loading
                ? 'Loading workspace...'
                : `Selamat datang, ${user?.fullName ?? 'Operator'}`}
            </h2>
            {portalMeta && (
              <p className="text-sm text-[var(--ssa-ink-muted)] mt-1">{portalMeta.focusSummary}</p>
            )}
          </div>

          {activeProject && (
            <div className="bg-[var(--ssa-sage-soft)] border border-[var(--ssa-sage)] rounded-lg px-4 py-3 text-sm shrink-0">
              <div className="flex items-center gap-2 font-mono text-xs text-[var(--ssa-olive-deep)] font-bold tabular-nums">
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
          className="bg-[var(--ssa-lemon)]/65 border border-[var(--ssa-olive)] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <EpcBeaconBellIcon
              size={20}
              className="text-[var(--ssa-olive-deep)] shrink-0 mt-0.5"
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
            className="min-h-[44px] px-4 py-2 bg-[var(--ssa-olive-deep)] hover:bg-[#3A4A2E] text-[var(--ssa-cream)] text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 shrink-0"
          >
            <span>Tindak Lanjuti</span>
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      )}

      {myDivisionSection && (
        <Card highlighted className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-[var(--ssa-olive-deep)] font-semibold">
              Tugas BoQ Divisi Anda · {BOQ_DIVISION_MAP[myDivisionSection.division].code}
            </p>
            <h3 className="text-lg font-bold text-[var(--ssa-ink)] mt-0.5">
              {BOQ_DIVISION_MAP[myDivisionSection.division].label}
            </h3>
            <p className="text-xs text-[var(--ssa-ink-muted)] mt-1 tabular-nums">
              Status Saat Ini:{' '}
              <span className="font-mono font-bold text-[var(--ssa-ink)]">
                {myDivisionSection.status}
              </span>{' '}
              · Subtotal Divisi:{' '}
              <span className="font-mono font-semibold text-[var(--ssa-ink)]">
                {formatIdr(myDivisionSection.sectionTotal)}
              </span>
            </p>
          </div>
          <Link
            href="/dashboard/boq"
            className="min-h-[44px] px-5 py-2.5 bg-[var(--ssa-olive-deep)] hover:bg-[#3A4A2E] text-[var(--ssa-cream)] font-semibold text-sm rounded-lg inline-flex items-center justify-center gap-2 transition-colors shrink-0"
          >
            <EpcBoqDraftingIcon size={16} />
            <span>Buka Lembar Kerja BoQ Divisi</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Card>
      )}

      {(user?.role === 'DIRECTOR' || user?.role === 'HR_ADMIN') &&
        stats &&
        stats.pendingApprovalPrCount > 0 && (
          <Card highlighted className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <EpcRelayAuditIcon
                size={22}
                className="text-[var(--ssa-olive-deep)] shrink-0 mt-0.5"
              />
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-[var(--ssa-olive-deep)] font-semibold">
                  Delegation of Authority (DOA) Queue
                </p>
                <h3 className="text-base font-bold text-[var(--ssa-ink)] mt-0.5">
                  {stats.pendingApprovalPrCount} Pengajuan Pemenang PO Menunggu Approval
                </h3>
                <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5">
                  PO bernilai &gt;= Rp 500 Juta wajib mendapat persetujuan Project Director.
                </p>
              </div>
            </div>
            <Link
              href="/dashboard/procurement"
              className="min-h-[44px] px-5 py-2.5 bg-[var(--ssa-olive-deep)] hover:bg-[#3A4A2E] text-[var(--ssa-cream)] font-semibold text-sm rounded-lg inline-flex items-center justify-center gap-2 shrink-0"
            >
              <span>Review DOA Procurement</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Card>
        )}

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

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleModules
          .filter((m) => m.id !== 'overview')
          .map((mod) => {
            const ModIcon = EPC_NAV_ICON_MAP[mod.iconName] ?? EpcCommandIcon;
            return (
              <Link
                key={mod.id}
                href={mod.href}
                className="bg-[var(--ssa-surface)] border border-[var(--ssa-border)] hover:border-[var(--ssa-olive-deep)] rounded-xl p-5 flex flex-col justify-between transition-colors group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-[var(--ssa-sage-soft)] text-[var(--ssa-olive-deep)] flex items-center justify-center shrink-0">
                        <ModIcon size={18} />
                      </span>
                      <h3 className="text-base font-semibold text-[var(--ssa-ink)] group-hover:text-[var(--ssa-olive-deep)] transition-colors truncate">
                        {mod.label}
                      </h3>
                    </div>
                    {mod.badge && <Badge variant="sage">{mod.badge}</Badge>}
                  </div>
                  <p className="text-sm text-[var(--ssa-ink-muted)] mt-2.5">{mod.shortDesc}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-[var(--ssa-border)] flex items-center justify-between text-xs font-semibold text-[var(--ssa-olive-deep)]">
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
