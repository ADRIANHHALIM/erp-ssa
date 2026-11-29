import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

export async function GET() {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const [projects, regions] = await Promise.all([
    prisma.project.findMany({
      orderBy: { code: 'asc' },
      include: {
        region: {
          select: {
            id: true,
            code: true,
            name: true,
            laborIndex: true,
            materialIndex: true,
            mobilizationCostPerTon: true,
          },
        },
      },
    }),
    prisma.region.findMany({
      orderBy: { code: 'asc' },
    }),
  ]);

  return NextResponse.json({ projects, regions });
}
