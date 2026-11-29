'use client';

import Link from 'next/link';
import { ArrowRight, MapPin, ShieldCheck, Layers } from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { SSA_ROLE_LABELS } from '@/lib/businessModules';

export default function DashboardPage() {
  const { user, activeProject, visibleModules, loading } = useERP();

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
                Active Role: <span className="font-semibold text-[#1E242B]">{SSA_ROLE_LABELS[user.role]}</span>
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-5 flex items-start gap-3">
          <Layers size={20} className="text-[#C2410C] shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-semibold text-[#1E242B]">
              Multi-Schema PostgreSQL Isolation
            </h4>
            <p className="text-xs text-[#525B66] mt-1">
              Domain tables are partitioned across <code className="font-mono">public</code>,{' '}
              <code className="font-mono">epc</code>, <code className="font-mono">hr</code>, and{' '}
              <code className="font-mono">audit</code> schemas for clean service boundaries.
            </p>
          </div>
        </div>
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-5 flex items-start gap-3">
          <ShieldCheck size={20} className="text-[#C2410C] shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-semibold text-[#1E242B]">
              Server-Enforced RBAC & Session Security
            </h4>
            <p className="text-xs text-[#525B66] mt-1">
              Every protected route and API endpoint verifies signed <code className="font-mono">HttpOnly</code>{' '}
              JWT sessions via <code className="font-mono">proxy.ts</code> and{' '}
              <code className="font-mono">requireApiSession</code>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
