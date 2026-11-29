'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  MapPin,
  Calculator,
  ClipboardList,
  Users,
  AlertTriangle,
  Webhook,
  BellRing,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { BOQ_DIVISION_MAP, SSA_PORTAL_META, SSA_ROLE_LABELS } from '@/lib/businessModules';
import { formatIdr } from '@/lib/format';
import type { BoqDivision, DivisionSubmissionStatus } from '@prisma/client';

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
      {/* Division Portal Command Banner */}
      <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded bg-[#1E242B] text-white font-mono text-[11px] font-semibold">
                {portalMeta ? portalMeta.portalName : 'PT SSA Operations Portal'}
              </span>
              {user && (
                <span className="font-mono text-xs text-[#525B66]">
                  Role: {SSA_ROLE_LABELS[user.role]}
                </span>
              )}
            </div>
            <h2 className="text-2xl font-bold text-[#1E242B] mt-2">
              {loading ? 'Loading workspace...' : `Selamat datang, ${user?.fullName ?? 'Operator'}`}
            </h2>
            {portalMeta && (
              <p className="text-sm text-[#525B66] mt-1">{portalMeta.focusSummary}</p>
            )}
          </div>

          {activeProject && (
            <div className="bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-4 py-3 text-sm shrink-0">
              <div className="flex items-center gap-2 font-mono text-xs text-[#C2410C] font-semibold tabular-nums">
                <MapPin size={14} />
                <span>{activeProject.code}</span>
              </div>
              <p className="font-semibold text-[#1E242B] mt-0.5">{activeProject.name}</p>
              <p className="text-xs text-[#525B66] mt-0.5">
                Region: {activeProject.region.name} · Geofence{' '}
                <span className="tabular-nums">{activeProject.geofenceRadiusM}m</span>
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Unread Division Reminder / Approval Banner */}
      {unreadNotifs.length > 0 && (
        <div
          role="region"
          aria-label="Unread notifications"
          className="bg-amber-50 border border-amber-300 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <BellRing size={20} className="text-[#C2410C] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-[#1E242B]">
                {unreadNotifs[0].title}
                {unreadNotifs.length > 1 ? ` (+${unreadNotifs.length - 1} notifikasi lain)` : ''}
              </p>
              <p className="text-xs text-[#525B66] mt-0.5">{unreadNotifs[0].message}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={unreadNotifs[0].actionUrl}
              onClick={() => markNotificationRead(unreadNotifs[0].id)}
              className="min-h-[44px] px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
            >
              <span>Tindak Lanjuti</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      )}

      {/* Division-Specific Action Highlight */}
      {myDivisionSection && (
        <div className="bg-[#FFFFFF] border-2 border-[#C2410C] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-[#C2410C] font-semibold">
              Tugas BoQ Divisi Anda · {BOQ_DIVISION_MAP[myDivisionSection.division].code}
            </p>
            <h3 className="text-lg font-bold text-[#1E242B] mt-0.5">
              {BOQ_DIVISION_MAP[myDivisionSection.division].label}
            </h3>
            <p className="text-xs text-[#525B66] mt-1 tabular-nums">
              Status Saat Ini:{' '}
              <span className="font-mono font-bold text-[#1E242B]">{myDivisionSection.status}</span>{' '}
              · Subtotal Divisi: <span className="font-mono font-semibold text-[#1E242B]">{formatIdr(myDivisionSection.sectionTotal)}</span>
            </p>
          </div>
          <Link
            href="/dashboard/boq"
            className="min-h-[44px] px-5 py-2.5 bg-[#1E242B] hover:bg-[#C2410C] text-white font-semibold text-sm rounded-lg inline-flex items-center justify-center gap-2 transition-colors shrink-0"
          >
            <Calculator size={16} />
            <span>Buka Lembar Kerja BoQ Divisi</span>
            <ArrowRight size={16} />
          </Link>
        </div>
      )}

      {(user?.role === 'DIRECTOR' || user?.role === 'HR_ADMIN') &&
        stats &&
        stats.pendingApprovalPrCount > 0 && (
          <div className="bg-[#FFFFFF] border-2 border-[#1E242B] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldCheck size={22} className="text-[#C2410C] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-[#C2410C] font-semibold">
                  Delegation of Authority (DOA) Queue
                </p>
                <h3 className="text-base font-bold text-[#1E242B] mt-0.5">
                  {stats.pendingApprovalPrCount} Pengajuan Pemenang PO Menunggu Approval
                </h3>
                <p className="text-xs text-[#525B66] mt-0.5">
                  PO bernilai &gt;= Rp 500 Juta wajib mendapat persetujuan Project Director.
                </p>
              </div>
            </div>
            <Link
              href="/dashboard/procurement"
              className="min-h-[44px] px-5 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg inline-flex items-center justify-center gap-2 shrink-0"
            >
              <span>Review DOA Procurement</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        )}

      {/* Live PostgreSQL KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#525B66]">
            <span>Master BoQ Value</span>
            <Calculator size={16} className="text-[#C2410C]" />
          </div>
          <p className="text-xl font-bold text-[#1E242B] font-mono tabular-nums mt-2">
            {stats ? formatIdr(stats.totalBoqValue) : '—'}
          </p>
          <p className="text-xs text-[#525B66] mt-1 tabular-nums flex items-center gap-1">
            {stats ? (
              <>
                <CheckCircle2 size={13} className="text-emerald-700" />
                <span>
                  {approvedDivCount}/{stats.boqSections.length || 4} Divisi Approved
                </span>
              </>
            ) : (
              'Loading...'
            )}
          </p>
        </div>

        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#525B66]">
            <span>Procurement Pipeline</span>
            <ClipboardList size={16} className="text-[#C2410C]" />
          </div>
          <p className="text-xl font-bold text-[#1E242B] font-mono tabular-nums mt-2">
            {stats ? `${stats.openPrCount} Open PR` : '—'}
          </p>
          <p className="text-xs text-[#525B66] mt-1 tabular-nums">
            {stats
              ? `${stats.pendingApprovalPrCount} Pending DOA · ${stats.issuedPoCount} PO Issued`
              : 'Loading...'}
          </p>
        </div>

        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#525B66]">
            <span>Assigned Workforce & HSE</span>
            <Users size={16} className="text-[#C2410C]" />
          </div>
          <p className="text-xl font-bold text-[#1E242B] font-mono tabular-nums mt-2">
            {stats ? `${stats.totalEmployeesCount} Personnel` : '—'}
          </p>
          <p className="text-xs mt-1 tabular-nums flex items-center gap-1">
            {stats && stats.hseExpiringCount > 0 ? (
              <span className="text-[#C2410C] font-semibold flex items-center gap-1">
                <AlertTriangle size={13} />
                {stats.hseExpiringCount} HSE cert expiring/expired
              </span>
            ) : (
              <span className="text-[#525B66]">All HSE certs compliant</span>
            )}
          </p>
        </div>

        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#525B66]">
            <span>Webhook Outbox Queue</span>
            <Webhook size={16} className="text-[#C2410C]" />
          </div>
          <p className="text-xl font-bold text-[#1E242B] font-mono tabular-nums mt-2">
            {stats ? `${stats.pendingOutboxCount} Pending` : '—'}
          </p>
          <p className="text-xs text-[#525B66] mt-1">
            HMAC-SHA256 dispatcher & HITL queue
          </p>
        </div>
      </div>

      {/* Role-Filtered Module Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleModules
          .filter((m) => m.id !== 'overview')
          .map((mod) => (
            <Link
              key={mod.id}
              href={mod.href}
              className="bg-[#FFFFFF] border border-[#D6D8DC] hover:border-[#C2410C] rounded-xl p-5 flex flex-col justify-between transition-colors group"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-[#1E242B] group-hover:text-[#C2410C] transition-colors">
                    {mod.label}
                  </h3>
                  {mod.badge && (
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#F7F6F2] border border-[#D6D8DC] text-[#1E242B] tabular-nums">
                      {mod.badge}
                    </span>
                  )}
                </div>
                <p className="text-sm text-[#525B66] mt-2">{mod.shortDesc}</p>
              </div>
              <div className="mt-4 pt-3 border-t border-[#D6D8DC] flex items-center justify-between text-xs font-semibold text-[#C2410C]">
                <span>Open Module</span>
                <ArrowRight size={14} />
              </div>
            </Link>
          ))}
      </div>
    </div>
  );
}
