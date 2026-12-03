import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { serializeRegion } from '@/lib/boqSerializer';

const createProjectSchema = z.object({
  code: z.string().min(3).max(60).trim().toUpperCase(),
  name: z.string().min(3).max(255).trim(),
  clientName: z.string().min(2).max(255).trim(),
  regionId: z.string().uuid(),
  siteAddress: z.string().min(5),
  siteLat: z.number().min(-90).max(90),
  siteLng: z.number().min(-180).max(180),
  geofenceRadiusM: z
    .number()
    .int()
    .min(100, 'Radius geofence minimal adalah 100 meter')
    .max(5000)
    .default(150),
});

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
            priceSourceRef: true,
            bpsProvinceKeyword: true,
            ikkValue: true,
            syncSource: true,
            lastSyncedAt: true,
          },
        },
      },
    }),
    prisma.region.findMany({
      orderBy: { code: 'asc' },
    }),
  ]);

  return NextResponse.json({
    projects: projects.map((p) => ({
      ...p,
      region: serializeRegion(p.region),
    })),
    regions: regions.map(serializeRegion),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiSession([
    'HR_ADMIN',
    'DIRECTOR',
    'ESTIMATOR',
    'ENG_CIVIL',
    'ENG_MECHANICAL',
    'ENG_ELECTRICAL',
  ]);
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = createProjectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid project payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const existing = await prisma.project.findUnique({ where: { code: parsed.data.code } });
  if (existing) {
    return NextResponse.json({ error: `Project code ${parsed.data.code} already exists.` }, { status: 409 });
  }

  const project = await prisma.project.create({
    data: {
      ...parsed.data,
      status: 'ACTIVE',
    },
    include: { region: true },
  });

  return NextResponse.json(
    {
      project: {
        ...project,
        region: serializeRegion(project.region),
      },
    },
    { status: 201 }
  );
}
