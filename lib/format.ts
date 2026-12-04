import {
  formatWibDate,
  formatWibPeriodLabel,
  formatWibTime,
  formatWibTimestamp,
  formatWibTimestampWithSeconds,
} from './worldTime';

export function formatIdr(amount: number | string): string {
  const num = Math.round(Number(amount) || 0);
  return `Rp ${num.toLocaleString('id-ID')}`;
}

export function formatTon(ton: number | string): string {
  const num = Number(ton) || 0;
  return `${num.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 3 })} Ton`;
}

export function getBpsSyncSourceMeta(syncSource?: string | null): {
  label: string;
  badgeClass: string;
} {
  if (syncSource === 'BPS_LIVE_API') {
    return {
      label: 'BPS Live API',
      badgeClass: 'bg-[#F0FDF4] text-[#166534] border-[#86EFAC]',
    };
  }
  if (syncSource === 'BPS_SNAPSHOT_FALLBACK') {
    return {
      label: 'BPS Snapshot',
      badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]',
    };
  }
  return {
    label: 'Seed Baseline',
    badgeClass: 'bg-[var(--ssa-surface)] text-[var(--ssa-ink)] border-[var(--ssa-border)]',
  };
}

export function formatSyncTimestamp(iso?: string | null): string {
  if (!iso) return 'Not synced yet';
  return formatWibTimestamp(iso);
}

export {
  formatWibDate,
  formatWibPeriodLabel,
  formatWibTime,
  formatWibTimestamp,
  formatWibTimestampWithSeconds,
};
