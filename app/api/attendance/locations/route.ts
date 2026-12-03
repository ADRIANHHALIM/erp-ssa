import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const createLocationSchema = z.object({
  code: z.string().min(3).max(60).trim().toUpperCase(),
  name: z.string().min(3).max(200).trim(),
  address: z.string().max(500).optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  radiusM: z.number().int().min(100, 'Radius minimal adalah 100 meter').max(5000).default(150),
  shiftStart: z.string().regex(/^\d{2}:\d{2}$/, 'Shift start must be HH:mm').default('08:00'),
  shiftEnd: z.string().regex(/^\d{2}:\d{2}$/, 'Shift end must be HH:mm').default('17:00'),
  lateToleranceM: z.number().int().min(0).max(120).default(15),
  hseGatePolicy: z.enum(['WARN_ONLY', 'BLOCK_CHECK_IN']).default('WARN_ONLY'),
  isActive: z.boolean().default(true),
});

export async function GET() {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const isHr = auth.session.role === 'HR_ADMIN';
  const locations = await prisma.attendanceLocation.findMany({
    where: isHr ? undefined : { isActive: true },
    orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
    include: {
      project: { select: { id: true, code: true, name: true } },
    },
  });

  return NextResponse.json({ locations });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiSession(['HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = createLocationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid attendance location payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const existing = await prisma.attendanceLocation.findUnique({
    where: { code: parsed.data.code },
  });
  if (existing) {
    return NextResponse.json(
      { error: `Location code ${parsed.data.code} already exists.` },
      { status: 409 }
    );
  }

  const location = await prisma.attendanceLocation.create({
    data: {
      ...parsed.data,
      createdById: auth.session.sub,
    },
    include: {
      project: { select: { id: true, code: true, name: true } },
    },
  });

  await prisma.auditLog.create({
    data: {
      projectId: location.projectId,
      actorId: auth.session.sub,
      actorRole: auth.session.role,
      action: 'ATTENDANCE_LOCATION_CREATED',
      entityType: 'AttendanceLocation',
      entityId: location.id,
      metadata: {
        code: location.code,
        name: location.name,
        radiusM: location.radiusM,
      },
    },
  });

  return NextResponse.json({ location }, { status: 201 });
}
