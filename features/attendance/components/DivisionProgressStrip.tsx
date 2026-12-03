'use client';

import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { Card, ExecutiveComboChart } from '@/components/ui';
import type { DivisionSummary } from '../types';

export interface CanonicalDivisionBucket {
  canonicalKey: string;
  shortLabel: string;
  fullLabel: string;
  rawDivisions: string[];
  total: number;
  present: number;
  hseWarning: number;
}

const CANONICAL_DIVISION_RULES: Array<{
  match: (raw: string) => boolean;
  canonicalKey: string;
  shortLabel: string;
  fullLabel: string;
}> = [
  {
    match: (r) => r.toLowerCase().includes('civil'),
    canonicalKey: 'Civil & Structural',
    shortLabel: 'Civil',
    fullLabel: 'Civil & Structural',
  },
  {
    match: (r) => r.toLowerCase().includes('mechanical'),
    canonicalKey: 'Mechanical & Piping',
    shortLabel: 'Mechanical',
    fullLabel: 'Mechanical & Piping',
  },
  {
    match: (r) => r.toLowerCase().includes('electrical'),
    canonicalKey: 'Electrical & Instrumentation',
    shortLabel: 'Electrical',
    fullLabel: 'Electrical & Instrumentation',
  },
  {
    match: (r) => r.toLowerCase().includes('field'),
    canonicalKey: 'Field Operations',
    shortLabel: 'Field Ops',
    fullLabel: 'Field Operations',
  },
  {
    match: (r) => r.toLowerCase().includes('proposal') || r.toLowerCase().includes('estimator'),
    canonicalKey: 'Proposal & Cost Control',
    shortLabel: 'Estimator',
    fullLabel: 'Proposal & Cost Control',
  },
  {
    match: (r) => r.toLowerCase().includes('procurement'),
    canonicalKey: 'Procurement',
    shortLabel: 'Procurement',
    fullLabel: 'Procurement',
  },
  {
    match: (r) => r.toLowerCase().includes('hr'),
    canonicalKey: 'HR & Central Admin',
    shortLabel: 'HR & GA',
    fullLabel: 'HR & Central Admin',
  },
  {
    match: (r) => r.toLowerCase().includes('management') || r.toLowerCase().includes('executive'),
    canonicalKey: 'Management & Executive',
    shortLabel: 'Management',
    fullLabel: 'Management & Executive',
  },
];

export function normalizeDivisionBuckets(
  byDivision: DivisionSummary[]
): CanonicalDivisionBucket[] {
  const map = new Map<string, CanonicalDivisionBucket>();

  for (const item of byDivision) {
    const rule = CANONICAL_DIVISION_RULES.find((r) => r.match(item.division));
    const canonicalKey = rule?.canonicalKey ?? item.division;
    const shortLabel = rule?.shortLabel ?? item.division;
    const fullLabel = rule?.fullLabel ?? item.division;

    const existing = map.get(canonicalKey);
    if (existing) {
      if (!existing.rawDivisions.includes(item.division)) {
        existing.rawDivisions.push(item.division);
      }
      existing.total += item.total;
      existing.present += item.present;
      existing.hseWarning += item.hseWarning;
    } else {
      map.set(canonicalKey, {
        canonicalKey,
        shortLabel,
        fullLabel,
        rawDivisions: [item.division],
        total: item.total,
        present: item.present,
        hseWarning: item.hseWarning,
      });
    }
  }

  return Array.from(map.values());
}

interface DivisionProgressStripProps {
  byDivision: DivisionSummary[];
  selectedDivision: string;
  selectedChartGroup: string | null;
  onSelectDivision: (division: string) => void;
  onSelectChartGroup: (bucket: CanonicalDivisionBucket | null) => void;
}

export function DivisionProgressStrip({
  byDivision,
  selectedDivision,
  selectedChartGroup,
  onSelectDivision,
  onSelectChartGroup,
}: DivisionProgressStripProps) {
  const buckets = useMemo(() => normalizeDivisionBuckets(byDivision), [byDivision]);

  if (byDivision.length === 0) return null;

  const activeBucket = buckets.find((b) => b.canonicalKey === selectedChartGroup) ?? null;

  return (
    <div className="space-y-4">
      <ExecutiveComboChart
        title="Kehadiran & Lembur per Divisi"
        subtitle="Perbandingan Total Manpower vs Hadir Hari Ini (Personel) serta Tingkat Kehadiran (%) lintas divisi."
        leftAxisUnit="Personel"
        rightAxisUnit="%"
        defaultOpen={true}
        selectedCategory={selectedChartGroup}
        onSelectCategory={(key) => {
          if (!key) {
            onSelectChartGroup(null);
            return;
          }
          const matched = buckets.find((b) => b.canonicalKey === key) ?? null;
          onSelectChartGroup(matched);
        }}
        categories={buckets.map((b) => ({
          key: b.canonicalKey,
          label: b.fullLabel,
          shortLabel: b.shortLabel,
          fullLabel: b.fullLabel,
        }))}
        bars={[
          {
            name: 'Total Manpower',
            values: buckets.map((b) => b.total),
            color: '#1E293B',
            strokeColor: '#0F172A',
          },
          {
            name: 'Hadir Hari Ini',
            values: buckets.map((b) => b.present),
            color: '#FF9A00',
            strokeColor: '#D97706',
          },
        ]}
        lines={[
          {
            name: 'Tingkat Kehadiran (%)',
            values: buckets.map((b) =>
              b.total > 0 ? Number(((b.present / b.total) * 100).toFixed(1)) : 0
            ),
            color: '#FF5A22',
          },
        ]}
        formatLeftValue={(v) => `${Math.round(v)} org`}
        formatRightValue={(v) => `${v.toFixed(1)}%`}
      />

      {activeBucket && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-lg bg-[#FFF7ED] border border-[#FDBA74] text-xs">
          <span className="font-semibold text-[#14171A]">
            Filter Grafik: {activeBucket.fullLabel} ({activeBucket.present}/{activeBucket.total} hadir)
          </span>
          <button
            type="button"
            onClick={() => onSelectChartGroup(null)}
            className="min-h-[32px] px-2.5 py-1 rounded-md bg-[#FFFFFF] border border-[#D4DDD7] text-[#C2410C] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-[#F8FAF9]"
          >
            <span>Hapus Filter</span>
            <X size={13} aria-hidden="true" />
          </button>
        </div>
      )}

      <Card className="p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--ssa-ink-muted)]">
            Rekap Per Divisi (Klik untuk Filter)
          </span>
          {selectedDivision !== 'ALL' && (
            <button
              type="button"
              onClick={() => onSelectDivision('ALL')}
              className="text-xs font-semibold text-[var(--ssa-orange-text)] hover:underline min-h-[32px] px-2 cursor-pointer"
            >
              Reset Filter Divisi
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {buckets.map((bucket) => {
            const isSelected =
              selectedChartGroup === bucket.canonicalKey ||
              bucket.rawDivisions.includes(selectedDivision);
            return (
              <button
                key={bucket.canonicalKey}
                type="button"
                onClick={() => onSelectChartGroup(isSelected ? null : bucket)}
                className={[
                  'text-left rounded-lg border px-3.5 py-2.5 min-h-[56px] transition-colors cursor-pointer',
                  isSelected
                    ? 'bg-[var(--ssa-amber)] border-[var(--ssa-orange)] text-[var(--ssa-ink)]'
                    : 'bg-[var(--ssa-surface-subtle)] border-[var(--ssa-border)] text-[var(--ssa-ink)] hover:bg-[var(--ssa-amber-soft)]/50',
                ].join(' ')}
              >
                <div className="text-xs font-semibold truncate">{bucket.fullLabel}</div>
                <div className="mt-1 flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--ssa-ink-muted)]">
                  <span>
                    Hadir:{' '}
                    <strong className="text-[var(--ssa-ink)]">
                      {bucket.present}/{bucket.total}
                    </strong>
                  </span>
                  {bucket.hseWarning > 0 && (
                    <span className="text-[var(--ssa-danger)] font-bold">
                      HSE {bucket.hseWarning}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
