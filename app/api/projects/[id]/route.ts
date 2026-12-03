import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { serializeRegion } from '@/lib/boqSerializer';

const updateProjectSchema = z.object({
  name: z.string().min(3).max(255).optional(),
  clientName: z.string().min(2).max(255).optional(),
  regionId: z.string().uuid().optional(),
  siteAddress: z.string().min(5).optional(),
  siteLat: z.number().min(-90).max(90).optional(),
  siteLng: z.number().min(-180).max(180).optional(),
  geofenceRadiusM: z
    .number()
    .int()
    .min(100, 'Radius geofence minimal adalah 100 meter')
    .max(5000)
    .optional(),
  status: z.enum(['ACTIVE', 'PLANNING', 'COMPLETED']).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession([
    'HR_ADMIN',
    'DIRECTOR',
    'ESTIMATOR',
    'ENG_CIVIL',
    'ENG_MECHANICAL',
    'ENG_ELECTRICAL',
  ]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const body = await request.json();
  const parsed = updateProjectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid project update payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const project = await prisma.project.findUnique({ where: { id } });
  if (!project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 });
  }

  const updated = await prisma.project.update({
    where: { id },
    data: parsed.data,
    include: { region: true },
  });

  return NextResponse.json({
    project: {
      ...updated,
      region: serializeRegion(updated.region),
    },
  });
}
