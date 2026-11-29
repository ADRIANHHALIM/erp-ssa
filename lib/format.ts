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
      badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-300',
    };
  }
  if (syncSource === 'BPS_SNAPSHOT_FALLBACK') {
    return {
      label: 'BPS Snapshot',
      badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
    };
  }
  return {
    label: 'Seed Baseline',
    badgeClass: 'bg-[#F7F6F2] text-[#1E242B] border-[#D6D8DC]',
  };
}

export function formatSyncTimestamp(iso?: string | null): string {
  if (!iso) return 'Not synced yet';
  return `${iso.slice(0, 16).replace('T', ' ')} UTC`;
}
