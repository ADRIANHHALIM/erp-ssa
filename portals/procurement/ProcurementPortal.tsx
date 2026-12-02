'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Card, EpcCraneHookIcon } from '@/components/ui';
import { PortalOverviewShell, usePortalOverview } from '../shared/PortalOverviewShell';

export function ProcurementPortal() {
  const stats = usePortalOverview();

  return (
    <PortalOverviewShell
      stats={stats}
      highlightSlot={
        <Card highlighted className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <EpcCraneHookIcon
              size={22}
              className="text-[var(--ssa-orange-text)] shrink-0 mt-0.5"
            />
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-[var(--ssa-orange-text)] font-semibold">
                Supply Chain &amp; Vendor Bidding Desk
              </p>
              <h3 className="text-base font-bold text-[var(--ssa-ink)] mt-0.5">
                {stats?.openPrCount ?? 0} Open Purchase Requests · {stats?.issuedPoCount ?? 0} PO Issued
              </h3>
              <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5">
                Bandingkan penawaran vendor pada matrix RFQ dan ajukan pemenang ke jalur DOA approval.
              </p>
            </div>
          </div>
          <Link
            href="/dashboard/procurement"
            className="min-h-[44px] px-5 py-2.5 bg-[var(--ssa-orange)] hover:bg-[var(--ssa-orange-hover)] text-[var(--ssa-ink)] font-semibold text-sm rounded-lg inline-flex items-center justify-center gap-2 shrink-0"
          >
            <span>Buka Procurement &amp; RFQ</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Card>
      }
    />
  );
}
