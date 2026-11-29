import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

export async function GET() {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const catalog = await prisma.materialCatalog.findMany({
    orderBy: [{ division: 'asc' }, { code: 'asc' }],
  });

  return NextResponse.json({ catalog });
}
