import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { serializeRegion } from '@/lib/boqSerializer';

export async function GET() {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const regions = await prisma.region.findMany({
    orderBy: { code: 'asc' },
  });

  return NextResponse.json({
    regions: regions.map(serializeRegion),
  });
}
