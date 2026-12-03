'use client';

import React, { useEffect, useState } from 'react';
import { ExecutiveComboChart } from '@/components/ui';
import { useERP } from '@/lib/erpContext';

interface ProjectBudgetPoint {
  projectId: string;
  code: string;
  shortLabel: string;
  fullLabel: string;
  boqBillion: number;
  committedPoBillion: number;
  absorptionPct: number;
}

const SHORT_SITE_NAMES: Record<string, string> = {
  'PRJ-SSA-2026-001': 'PRJ-001 Cikande',
  'PRJ-SSA-2026-002': 'PRJ-002 Batang',
  'PRJ-SSA-2026-003': 'PRJ-003 Balikpapan',
  'PRJ-SSA-2026-004': 'PRJ-004 Morowali',
};

export function ProjectBudgetAbsorptionChart() {
  const { activeProjectId, setActiveProjectId } = useERP();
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
        const boqs: Array<{
          project?: { id: string; code: string; name: string };
          grandTotal?: number;
        }> = boqData.boqs ?? [];
        const prs: Array<{
          project?: { id: string; code: string; name: string };
          status?: string;
          totalEstimate?: number;
          vendorQuotes?: Array<{ isSelected: boolean; quotedAmount: number }>;
        }> = procData.purchaseRequests ?? [];

        const byCode = new Map<
          string,
          { projectId: string; name: string; boqTotal: number; poTotal: number }
        >();

        for (const b of boqs) {
          const code = b.project?.code;
          if (!code || !b.project) continue;
          const prev = byCode.get(code) ?? {
            projectId: b.project.id,
            name: b.project.name,
            boqTotal: 0,
            poTotal: 0,
          };
          prev.boqTotal += Number(b.grandTotal ?? 0);
          byCode.set(code, prev);
        }

        for (const pr of prs) {
          const code = pr.project?.code;
          if (!code || !pr.project) continue;
          const isCommitted =
            pr.status === 'PO_ISSUED' ||
            pr.status === 'COMPLETED' ||
            pr.status === 'PENDING_APPROVAL';
          if (!isCommitted) continue;
          const selectedQuote = pr.vendorQuotes?.find((q) => q.isSelected);
          const committedVal = selectedQuote
            ? Number(selectedQuote.quotedAmount)
            : Number(pr.totalEstimate ?? 0);
          const prev = byCode.get(code) ?? {
            projectId: pr.project.id,
            name: pr.project.name,
            boqTotal: 0,
            poTotal: 0,
          };
          prev.poTotal += committedVal;
          byCode.set(code, prev);
        }

        const sorted = Array.from(byCode.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([code, vals]) => ({
            projectId: vals.projectId,
            code,
            shortLabel: SHORT_SITE_NAMES[code] ?? code.replace('PRJ-SSA-2026-', 'PRJ-'),
            fullLabel: `${code} — ${vals.name}`,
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
      selectedCategory={activeProjectId}
      onSelectCategory={(pid) => {
        if (pid) setActiveProjectId(pid);
      }}
      categories={points.map((p) => ({
        key: p.projectId,
        label: p.fullLabel,
        shortLabel: p.shortLabel,
        fullLabel: p.fullLabel,
      }))}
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
