import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const updateLocationSchema = z.object({
  name: z.string().min(3).max(200).trim().optional(),
  address: z.string().max(500).optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  radiusM: z.number().int().min(100, 'Radius minimal adalah 100 meter').max(5000).optional(),
  shiftStart: z.string().regex(/^\d{2}:\d{2}$/, 'Shift start must be HH:mm').optional(),
  shiftEnd: z.string().regex(/^\d{2}:\d{2}$/, 'Shift end must be HH:mm').optional(),
  lateToleranceM: z.number().int().min(0).max(120).optional(),
  hseGatePolicy: z.enum(['WARN_ONLY', 'BLOCK_CHECK_IN']).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(['HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const body = await request.json();
  const parsed = updateLocationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid attendance location update', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const existing = await prisma.attendanceLocation.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'Attendance location not found' }, { status: 404 });
  }

  const location = await prisma.attendanceLocation.update({
    where: { id },
    data: parsed.data,
    include: {
      project: { select: { id: true, code: true, name: true } },
    },
  });

  return NextResponse.json({ location });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(['HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const existing = await prisma.attendanceLocation.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'Attendance location not found' }, { status: 404 });
  }

  await prisma.attendanceLocation.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
