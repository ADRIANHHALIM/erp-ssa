import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { formatWibTimestamp } from '@/lib/worldTime';

export const dynamic = 'force-dynamic';

export async function GET() {
  const serverTimeWib = formatWibTimestamp(new Date());
  const uptimeSec = Math.round(process.uptime());
  const version = process.env.npm_package_version || '0.1.0';

  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      {
        status: 'ok',
        serverTimeWib,
        database: 'ok',
        uptimeSec,
        version,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Healthcheck database probe failed:', error);
    return NextResponse.json(
      {
        status: 'degraded',
        serverTimeWib,
        database: 'error',
        uptimeSec,
        version,
      },
      { status: 503 }
    );
  }
}
