'use client';

import React, { useEffect, useState } from 'react';
import { ExecutiveComboChart } from '@/components/ui';

interface ProjectBudgetPoint {
  code: string;
  boqBillion: number;
  committedPoBillion: number;
  absorptionPct: number;
}

export function ProjectBudgetAbsorptionChart() {
  const [points, setPoints] = useState<ProjectBudgetPoint[]>([]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch('/api/boq', { credentials: 'include' }).then((r) => (r.ok ? r.json() : { boqs: [] })),
      fetch('/api/procurement', { credentials: 'include' }).then((r) =>
        r.ok ? r.json() : { purchaseRequests: [] }
      ),
    ])
      .then(([boqData, procData]) => {
        if (cancelled) return;
        const boqs: Array<{ project?: { code: string }; grandTotal?: number }> = boqData.boqs ?? [];
        const prs: Array<{
          project?: { code: string };
          status?: string;
          totalEstimate?: number;
          vendorQuotes?: Array<{ isSelected: boolean; quotedAmount: number }>;
        }> = procData.purchaseRequests ?? [];

        const byCode = new Map<string, { boqTotal: number; poTotal: number }>();

        for (const b of boqs) {
          const code = b.project?.code;
          if (!code) continue;
          const prev = byCode.get(code) ?? { boqTotal: 0, poTotal: 0 };
          prev.boqTotal += Number(b.grandTotal ?? 0);
          byCode.set(code, prev);
        }

        for (const pr of prs) {
          const code = pr.project?.code;
          if (!code) continue;
          const isCommitted =
            pr.status === 'PO_ISSUED' || pr.status === 'COMPLETED' || pr.status === 'PENDING_APPROVAL';
          if (!isCommitted) continue;
          const selectedQuote = pr.vendorQuotes?.find((q) => q.isSelected);
          const committedVal = selectedQuote
            ? Number(selectedQuote.quotedAmount)
            : Number(pr.totalEstimate ?? 0);
          const prev = byCode.get(code) ?? { boqTotal: 0, poTotal: 0 };
          prev.poTotal += committedVal;
          byCode.set(code, prev);
        }

        const sorted = Array.from(byCode.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([code, vals]) => ({
            code: code.replace('PRJ-SSA-2026-', 'PRJ-'),
            boqBillion: Number((vals.boqTotal / 1_000_000_000).toFixed(2)),
            committedPoBillion: Number((vals.poTotal / 1_000_000_000).toFixed(2)),
            absorptionPct:
              vals.boqTotal > 0
                ? Number(((vals.poTotal / vals.boqTotal) * 100).toFixed(1))
                : 0,
          }));

        setPoints(sorted);
      })
      .catch(() => {
        // Non-blocking executive telemetry widget
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (points.length === 0) return null;

  return (
    <ExecutiveComboChart
      title="Ringkasan Anggaran Proyek & Serapan PO"
      subtitle="Perbandingan BoQ Grand Total vs Committed PO (Rp Miliar) dan rasio Serapan Anggaran (%) di 4 site EPC."
      leftAxisUnit="Rp Miliar"
      rightAxisUnit="%"
      defaultOpen={true}
      categories={points.map((p) => p.code)}
      bars={[
        {
          name: 'BoQ Grand Total',
          values: points.map((p) => p.boqBillion),
          color: '#1E293B',
          strokeColor: '#0F172A',
        },
        {
          name: 'Committed PO',
          values: points.map((p) => p.committedPoBillion),
          color: '#FF9A00',
          strokeColor: '#D97706',
        },
      ]}
      lines={[
        {
          name: 'Serapan Anggaran (%)',
          values: points.map((p) => p.absorptionPct),
          color: '#FF5A22',
        },
      ]}
      formatLeftValue={(v) => `Rp ${v.toFixed(2)} M`}
      formatRightValue={(v) => `${v.toFixed(1)}%`}
    />
  );
}
