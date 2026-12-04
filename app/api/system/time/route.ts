import { NextResponse } from 'next/server';
import {
  WIB_TIMEZONE,
  WIB_UTC_OFFSET_MINUTES,
  formatWibDate,
  formatWibTime,
  getWibParts,
} from '@/lib/worldTime';

export const dynamic = 'force-dynamic';

export async function GET() {
  const now = new Date();
  const parts = getWibParts(now);

  return NextResponse.json(
    {
      serverEpochMs: now.getTime(),
      serverIsoUtc: now.toISOString(),
      wibDate: parts.isoDate,
      wibPeriod: parts.period,
      wibYear: parts.year,
      wibFormattedDate: formatWibDate(now),
      wibFormattedTime: formatWibTime(now, true),
      timezone: WIB_TIMEZONE,
      utcOffsetMinutes: WIB_UTC_OFFSET_MINUTES,
    },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    }
  );
}
