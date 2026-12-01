'use client';

import React from 'react';

export interface PageHeaderProps {
  kicker: string;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}

export function PageHeader({ kicker, title, subtitle, icon, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-xs font-mono uppercase tracking-wider text-[var(--ssa-ink-muted)]">
          {kicker}
        </p>
        <h2 className="text-2xl font-bold text-[var(--ssa-ink)] mt-0.5 flex items-center gap-2.5">
          {icon && (
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-lg bg-[var(--ssa-sage-soft)] border border-[var(--ssa-sage)] text-[var(--ssa-olive-deep)] flex items-center justify-center shrink-0"
            >
              {icon}
            </span>
          )}
          <span className="truncate">{title}</span>
        </h2>
        {subtitle && <p className="text-sm text-[var(--ssa-ink-muted)] mt-1">{subtitle}</p>}
      </div>

      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
