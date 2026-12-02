'use client';

import React from 'react';

const PORTAL_ACCOUNT_GROUPS = [
  {
    groupLabel: 'Central Command & Management',
    accounts: [
      { label: 'HR & Central Admin', email: 'hr.admin@ptssa.co.id', code: 'HR_ADMIN' },
      { label: 'Project Director', email: 'director@ptssa.co.id', code: 'DIRECTOR' },
    ],
  },
  {
    groupLabel: 'Engineering Divisions (BoQ Contributors)',
    accounts: [
      { label: 'Civil & Structural', email: 'civil@ptssa.co.id', code: 'ENG_CIVIL' },
      { label: 'Mechanical & Piping', email: 'mechanical@ptssa.co.id', code: 'ENG_MECHANICAL' },
      { label: 'Electrical & E&I', email: 'electrical@ptssa.co.id', code: 'ENG_ELECTRICAL' },
    ],
  },
  {
    groupLabel: 'Commercial & Site Operations',
    accounts: [
      { label: 'Estimator / Cost Ctrl', email: 'estimator@ptssa.co.id', code: 'ESTIMATOR' },
      { label: 'Procurement Lead', email: 'procurement@ptssa.co.id', code: 'PROCUREMENT' },
      { label: 'Site Field Worker', email: 'worker.welder@ptssa.co.id', code: 'WORKER' },
    ],
  },
] as const;

export const PORTAL_ACCOUNT_PASSWORD = 'SsaDemo2026!';

interface DemoPortalGridProps {
  loading: boolean;
  onSelectAccount: (email: string) => void;
}

export function DemoPortalGrid({ loading, onSelectAccount }: DemoPortalGridProps) {
  return (
    <div className="mt-6 pt-5 border-t border-[var(--ssa-border)] space-y-4">
      <p className="text-xs font-mono uppercase tracking-wider text-[var(--ssa-ink-muted)]">
        8 Division Portal Accounts (Click to Sign In or Enter Credentials)
      </p>

      {PORTAL_ACCOUNT_GROUPS.map((group) => (
        <div key={group.groupLabel}>
          <p className="text-[11px] font-semibold text-[var(--ssa-ink-muted)] mb-1.5">
            {group.groupLabel}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {group.accounts.map((acct) => (
              <button
                key={acct.code}
                type="button"
                disabled={loading}
                onClick={() => onSelectAccount(acct.email)}
                className="min-h-[44px] px-3 py-2.5 text-left rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface)] hover:border-[var(--ssa-orange)] hover:bg-[var(--ssa-amber-soft)] transition-colors cursor-pointer disabled:opacity-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--ssa-ink)] truncate">
                    {acct.label}
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--ssa-amber-soft)] text-[var(--ssa-amber-text)] shrink-0">
                    {acct.code}
                  </span>
                </div>
                <span className="block text-[11px] font-mono text-[var(--ssa-ink)] truncate mt-1">
                  User: {acct.email}
                </span>
                <span className="block text-[11px] font-mono text-[var(--ssa-ink-muted)] truncate">
                  Pass: {PORTAL_ACCOUNT_PASSWORD}
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
