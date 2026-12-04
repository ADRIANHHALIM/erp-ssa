export const WIB_TIMEZONE = 'Asia/Jakarta';
export const WIB_UTC_OFFSET_MINUTES = 420;
export const CLOCK_DRIFT_THRESHOLD_MS = 120_000;

export interface WibParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number; // 0 = Sun ... 6 = Sat
  isoDate: string; // YYYY-MM-DD
  period: string;  // YYYY-MM
}

const MONTH_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
] as const;

const MONTH_LONG_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
] as const;

const wibPartsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: WIB_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  weekday: 'short',
  hourCycle: 'h23',
});

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function toDate(value: Date | string | number): Date {
  return value instanceof Date ? value : new Date(value);
}

export function getWibParts(date: Date | string | number = new Date()): WibParts {
  const d = toDate(date);
  const parts = wibPartsFormatter.formatToParts(d);
  const lookup: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') lookup[p.type] = p.value;
  }

  const year = Number(lookup.year);
  const month = Number(lookup.month);
  const day = Number(lookup.day);
  const hour = Number(lookup.hour) % 24;
  const minute = Number(lookup.minute);
  const second = Number(lookup.second);
  const weekday = WEEKDAY_MAP[lookup.weekday ?? 'Mon'] ?? 1;

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekday,
    isoDate: `${year}-${mm}-${dd}`,
    period: `${year}-${mm}`,
  };
}

export function getWibYear(date: Date | string | number = new Date()): number {
  return getWibParts(date).year;
}

export function isWibWeekend(date: Date | string | number = new Date()): boolean {
  const wd = getWibParts(date).weekday;
  return wd === 0 || wd === 6;
}

/**
 * Returns `count` YYYY-MM periods ending with `anchor`'s WIB month (oldest -> newest).
 */
export function getRollingPeriods(
  count: number,
  anchor: Date | string | number = new Date()
): string[] {
  const { year, month } = getWibParts(anchor);
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(year, month - 1 - i, 1));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    result.push(`${y}-${m}`);
  }
  return result;
}

/**
 * Returns `count` closed YYYY-MM periods strictly prior to `anchor`'s WIB month (oldest -> newest).
 */
export function getPreviousClosedPeriods(
  count: number,
  anchor: Date | string | number = new Date()
): string[] {
  const { year, month } = getWibParts(anchor);
  const result: string[] = [];
  for (let i = count; i >= 1; i--) {
    const d = new Date(Date.UTC(year, month - 1 - i, 1));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    result.push(`${y}-${m}`);
  }
  return result;
}

/**
 * Exact UTC start/end timestamps for a WIB calendar date (YYYY-MM-DD).
 */
export function getWibDayBoundsUtc(isoDate: string): { startUtc: Date; endUtc: Date } {
  const clean = isoDate.slice(0, 10);
  const startUtc = new Date(`${clean}T00:00:00.000+07:00`);
  const endUtc = new Date(`${clean}T23:59:59.999+07:00`);
  return { startUtc, endUtc };
}

/**
 * Exact UTC start/end timestamps for a WIB month period (YYYY-MM).
 */
export function getWibPeriodBoundsUtc(period: string): {
  startUtc: Date;
  endUtc: Date;
  daysInMonth: number;
} {
  const [yrStr, moStr] = period.split('-');
  const year = Number(yrStr);
  const month = Number(moStr);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, '0');
  const ddEnd = String(daysInMonth).padStart(2, '0');
  return {
    startUtc: new Date(`${year}-${mm}-01T00:00:00.000+07:00`),
    endUtc: new Date(`${year}-${mm}-${ddEnd}T23:59:59.999+07:00`),
    daysInMonth,
  };
}

export function formatWibPeriodLabel(
  period: string,
  style: 'short' | 'long' = 'short'
): string {
  const [yr, mo] = period.split('-');
  const idx = Number(mo) - 1;
  if (idx < 0 || idx > 11 || !yr) return period;
  const list = style === 'long' ? MONTH_LONG_ID : MONTH_SHORT_ID;
  return `${list[idx]} ${yr}`;
}

export function formatWibDate(date: Date | string | number): string {
  const d = toDate(date);
  if (Number.isNaN(d.getTime())) return '-';
  const p = getWibParts(d);
  const dd = String(p.day).padStart(2, '0');
  return `${dd} ${MONTH_SHORT_ID[p.month - 1]} ${p.year}`;
}

export function formatWibTime(
  date: Date | string | number,
  withSeconds = false
): string {
  const d = toDate(date);
  if (Number.isNaN(d.getTime())) return '-';
  const p = getWibParts(d);
  const hh = String(p.hour).padStart(2, '0');
  const min = String(p.minute).padStart(2, '0');
  if (!withSeconds) return `${hh}:${min} WIB`;
  const sec = String(p.second).padStart(2, '0');
  return `${hh}:${min}:${sec} WIB`;
}

export function formatWibTimestamp(date: Date | string | number): string {
  const d = toDate(date);
  if (Number.isNaN(d.getTime())) return '-';
  return `${formatWibDate(d)}, ${formatWibTime(d, false)}`;
}

export function formatWibTimestampWithSeconds(date: Date | string | number): string {
  const d = toDate(date);
  if (Number.isNaN(d.getTime())) return '-';
  return `${formatWibDate(d)}, ${formatWibTime(d, true)}`;
}

export function parseWibDateTime(isoDate: string, hhmm: string): Date {
  const time = hhmm.length === 5 ? `${hhmm}:00` : hhmm;
  return new Date(`${isoDate.slice(0, 10)}T${time}+07:00`);
}
