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
} from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { SSA_ROLE_LABELS } from '@/lib/businessModules';
import { formatIdr } from '@/lib/format';

interface OverviewStats {
  activeProjectsCount: number;
  totalBoqCount: number;
  totalBoqValue: number;
  openPrCount: number;
  issuedPoCount: number;
  totalEmployeesCount: number;
  hseExpiringCount: number;
  pendingOutboxCount: number;
}

export default function DashboardPage() {
  const { user, activeProject, activeProjectId, visibleModules, loading } = useERP();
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

  return (
    <div className="space-y-6">
      <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-[#525B66]">
              PT Sepuluh Sumber Anugerah — Operations Command
            </p>
            <h2 className="text-2xl font-bold text-[#1E242B] mt-1">
              {loading ? 'Loading workspace...' : `Welcome, ${user?.fullName ?? 'Operator'}`}
            </h2>
            {user && (
              <p className="text-sm text-[#525B66] mt-1">
                Active Role:{' '}
                <span className="font-semibold text-[#1E242B]">{SSA_ROLE_LABELS[user.role]}</span>
              </p>
            )}
          </div>

          {activeProject && (
            <div className="bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-4 py-3 text-sm">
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

      {/* Live PostgreSQL KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#525B66]">
            <span>Project BoQ Value</span>
            <Calculator size={16} className="text-[#C2410C]" />
          </div>
          <p className="text-xl font-bold text-[#1E242B] font-mono tabular-nums mt-2">
            {stats ? formatIdr(stats.totalBoqValue) : '—'}
          </p>
          <p className="text-xs text-[#525B66] mt-1 tabular-nums">
            {stats ? `${stats.totalBoqCount} BoQ revisions · ${stats.activeProjectsCount} active projects` : 'Loading...'}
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
            {stats ? `${stats.issuedPoCount} PO issued on active project` : 'Loading...'}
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
            Queued for Phase 3 n8n dispatcher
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
