'use client';

import React from 'react';
import { Card, ExecutiveComboChart } from '@/components/ui';
import type { DivisionSummary } from '../types';

interface DivisionProgressStripProps {
  byDivision: DivisionSummary[];
  selectedDivision: string;
  onSelectDivision: (division: string) => void;
}

export function DivisionProgressStrip({
  byDivision,
  selectedDivision,
  onSelectDivision,
}: DivisionProgressStripProps) {
  if (byDivision.length === 0) return null;

  const shortDivisionLabel = (name: string) =>
    name.length > 14 ? `${name.slice(0, 12)}..` : name;

  return (
    <div className="space-y-4">
      <ExecutiveComboChart
        title="Kehadiran & Lembur per Divisi"
        subtitle="Perbandingan Total Manpower vs Hadir Hari Ini (Personel) serta Tingkat Kehadiran (%) lintas divisi."
        leftAxisUnit="Personel"
        rightAxisUnit="%"
        defaultOpen={true}
        categories={byDivision.map((d) => shortDivisionLabel(d.division))}
        bars={[
          {
            name: 'Total Manpower',
            values: byDivision.map((d) => d.total),
            color: '#1E293B',
            strokeColor: '#0F172A',
          },
          {
            name: 'Hadir Hari Ini',
            values: byDivision.map((d) => d.present),
            color: '#FF9A00',
            strokeColor: '#D97706',
          },
        ]}
        lines={[
          {
            name: 'Tingkat Kehadiran (%)',
            values: byDivision.map((d) =>
              d.total > 0 ? Number(((d.present / d.total) * 100).toFixed(1)) : 0
            ),
            color: '#FF5A22',
          },
        ]}
        formatLeftValue={(v) => `${Math.round(v)} org`}
        formatRightValue={(v) => `${v.toFixed(1)}%`}
      />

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
        {byDivision.map((item) => {
          const isSelected = selectedDivision === item.division;
          return (
            <button
              key={item.division}
              type="button"
              onClick={() => onSelectDivision(isSelected ? 'ALL' : item.division)}
              className={[
                'text-left rounded-lg border px-3.5 py-2.5 min-h-[56px] transition-colors cursor-pointer',
                isSelected
                  ? 'bg-[var(--ssa-amber)] border-[var(--ssa-orange)] text-[var(--ssa-ink)]'
                  : 'bg-[var(--ssa-surface-subtle)] border-[var(--ssa-border)] text-[var(--ssa-ink)] hover:bg-[var(--ssa-amber-soft)]/50',
              ].join(' ')}
            >
              <div className="text-xs font-semibold truncate">{item.division}</div>
              <div className="mt-1 flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--ssa-ink-muted)]">
                <span>
                  Hadir: <strong className="text-[var(--ssa-ink)]">{item.present}/{item.total}</strong>
                </span>
                {item.hseWarning > 0 && (
                  <span className="text-[var(--ssa-danger)] font-bold">
                    HSE {item.hseWarning}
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
