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
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div className="min-w-0">
        <p className="text-[11px] sm:text-xs font-mono uppercase tracking-wider text-[var(--ssa-ink-muted)] break-words">
          {kicker}
        </p>
        <h2 className="text-xl sm:text-2xl font-bold text-[var(--ssa-ink)] mt-0.5 flex items-center gap-2.5 min-w-0">
          {icon && (
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-lg bg-[var(--ssa-amber-soft)] border border-[var(--ssa-amber-border)] text-[var(--ssa-orange-text)] flex items-center justify-center shrink-0"
            >
              {icon}
            </span>
          )}
          <span className="break-words">{title}</span>
        </h2>
        {subtitle && <p className="text-sm text-[var(--ssa-ink-muted)] mt-1">{subtitle}</p>}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}
