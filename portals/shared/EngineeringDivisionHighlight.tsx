'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { BOQ_DIVISION_MAP } from '@/lib/businessModules';
import { formatIdr } from '@/lib/format';
import { Card, EpcBoqDraftingIcon, EpcSiteGateIcon } from '@/components/ui';
import type { OverviewStats } from './PortalOverviewShell';

export function EngineeringDivisionHighlight({
  stats,
  role,
  divisionTitle,
}: {
  stats: OverviewStats | null;
  role: 'ENG_CIVIL' | 'ENG_MECHANICAL' | 'ENG_ELECTRICAL';
  divisionTitle: string;
}) {
  const myDivisionSection = stats?.boqSections
    ? stats.boqSections.find((s) => s.assignedRole === role) ?? null
    : null;

  return (
    <div className="space-y-4">
      {myDivisionSection ? (
        <Card highlighted className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-[var(--ssa-orange-text)] font-semibold">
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
          <div className="flex flex-wrap gap-2 shrink-0">
            <Link
              href="/dashboard/boq"
              className="min-h-[44px] px-5 py-2.5 bg-[var(--ssa-orange)] hover:bg-[var(--ssa-orange-hover)] text-[var(--ssa-ink)] font-semibold text-sm rounded-lg inline-flex items-center justify-center gap-2 transition-colors"
            >
              <EpcBoqDraftingIcon size={16} />
              <span>Buka Lembar Kerja BoQ</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link
              href="/dashboard/absence"
              className="min-h-[44px] px-4 py-2.5 bg-[var(--ssa-surface)] border border-[var(--ssa-border)] hover:border-[var(--ssa-amber)] text-[var(--ssa-ink)] font-semibold text-sm rounded-lg inline-flex items-center justify-center gap-2"
            >
              <EpcSiteGateIcon size={16} />
              <span>Absence</span>
            </Link>
          </div>
        </Card>
      ) : (
        <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-[var(--ssa-orange-text)] font-semibold">
              {divisionTitle}
            </p>
            <h3 className="text-base font-bold text-[var(--ssa-ink)] mt-0.5">
              Lembar Kerja Divisi &amp; Check-In Site
            </h3>
          </div>
          <Link
            href="/dashboard/boq"
            className="min-h-[44px] px-5 py-2.5 bg-[var(--ssa-orange)] hover:bg-[var(--ssa-orange-hover)] text-[var(--ssa-ink)] font-semibold text-sm rounded-lg inline-flex items-center justify-center gap-2 shrink-0"
          >
            <span>Buka BoQ Divisi</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Card>
      )}
    </div>
  );
}
