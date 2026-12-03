'use client';

import React, { useState } from 'react';
import { Users } from 'lucide-react';
import { Badge, Button, Input, Modal, Select } from '@/components/ui';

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

interface DemoAccountItem {
  email: string;
  fullName: string;
  role: string;
  nik: string;
  division: string;
  jobTitle: string;
  projectCode: string;
}

interface DemoPortalGridProps {
  loading: boolean;
  onSelectAccount: (email: string) => void;
}

export function DemoPortalGrid({ loading, onSelectAccount }: DemoPortalGridProps) {
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [accounts, setAccounts] = useState<DemoAccountItem[]>([]);
  const [loadingDir, setLoadingDir] = useState(false);
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [siteFilter, setSiteFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const openDirectory = () => {
    setDirectoryOpen(true);
    if (accounts.length === 0) {
      setLoadingDir(true);
      fetch('/api/auth/demo-accounts')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.accounts) setAccounts(data.accounts);
        })
        .finally(() => setLoadingDir(false));
    }
  };

  const q = search.trim().toLowerCase();
  const filteredAccounts = accounts.filter((a) => {
    if (roleFilter !== 'ALL' && a.role !== roleFilter) return false;
    if (siteFilter !== 'ALL' && a.projectCode !== siteFilter) return false;
    if (
      q &&
      !a.fullName.toLowerCase().includes(q) &&
      !a.email.toLowerCase().includes(q) &&
      !a.nik.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="mt-6 pt-5 border-t border-[var(--ssa-border)] space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <p className="text-xs font-mono uppercase tracking-wider text-[var(--ssa-ink-muted)]">
          8 Division Portal Accounts (Click to Sign In)
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={openDirectory}
        >
          <Users size={14} aria-hidden="true" />
          <span>Direktori Simulasi 52 Akun</span>
        </Button>
      </div>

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

      <Modal
        open={directoryOpen}
        onClose={() => setDirectoryOpen(false)}
        title="Direktori Simulasi 52 Akun EPC"
        subtitle={`Password semua akun: ${PORTAL_ACCOUNT_PASSWORD}`}
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, NIK, email..."
              aria-label="Cari akun simulasi"
            />
            <Select
              aria-label="Filter Portal Role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="ALL">Semua Portal (8 Role)</option>
              <option value="HR_ADMIN">HR_ADMIN</option>
              <option value="DIRECTOR">DIRECTOR</option>
              <option value="ESTIMATOR">ESTIMATOR</option>
              <option value="PROCUREMENT">PROCUREMENT</option>
              <option value="ENG_CIVIL">ENG_CIVIL</option>
              <option value="ENG_MECHANICAL">ENG_MECHANICAL</option>
              <option value="ENG_ELECTRICAL">ENG_ELECTRICAL</option>
              <option value="WORKER">WORKER</option>
            </Select>
            <Select
              aria-label="Filter Site Proyek"
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
            >
              <option value="ALL">Semua Site</option>
              <option value="PRJ-SSA-2026-001">Cikande (PRJ-001)</option>
              <option value="PRJ-SSA-2026-002">Batang (PRJ-002)</option>
              <option value="PRJ-SSA-2026-003">Balikpapan (PRJ-003)</option>
              <option value="PRJ-SSA-2026-004">Morowali (PRJ-004)</option>
            </Select>
          </div>

          {loadingDir ? (
            <p className="text-sm text-[var(--ssa-ink-muted)] py-6 text-center">
              Memuat direktori 52 akun...
            </p>
          ) : (
            <div className="max-h-[55vh] overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
              {filteredAccounts.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setDirectoryOpen(false);
                    onSelectAccount(acct.email);
                  }}
                  className="p-3 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface)] hover:border-[var(--ssa-orange)] hover:bg-[var(--ssa-amber-soft)] text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--ssa-ink)] truncate">
                      {acct.fullName}
                    </span>
                    <Badge variant="lemon">{acct.role}</Badge>
                  </div>
                  <div className="text-[11px] font-mono text-[var(--ssa-ink-muted)] mt-0.5 truncate">
                    {acct.nik} · {acct.projectCode}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--ssa-ink)] mt-0.5 truncate">
                    {acct.email}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
