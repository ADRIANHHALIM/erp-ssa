import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const createCorrectionSchema = z.object({
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD wajib diisi'),
  correctionType: z.enum([
    'MISSED_CLOCK_IN',
    'MISSED_CLOCK_OUT',
    'OVERTIME_CLAIM',
    'SITE_OVERRIDE',
  ]),
  projectId: z.string().uuid().optional().nullable(),
  locationId: z.string().uuid().optional().nullable(),
  requestedClockIn: z.string().optional().nullable(),
  requestedClockOut: z.string().optional().nullable(),
  requestedOvertimeMinutes: z.number().int().min(0).max(720).default(0),
  reason: z.string().min(5, 'Alasan minimal 5 karakter').max(1000).trim(),
});

export async function GET() {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const isHr = auth.session.role === 'HR_ADMIN';
  let employeeIdFilter: string | undefined;

  if (!isHr) {
    const emp = await prisma.employee.findUnique({
      where: { userId: auth.session.sub },
      select: { id: true },
    });
    if (!emp) {
      return NextResponse.json({ corrections: [] });
    }
    employeeIdFilter = emp.id;
  }

  const corrections = await prisma.attendanceCorrection.findMany({
    where: employeeIdFilter ? { employeeId: employeeIdFilter } : undefined,
    orderBy: { createdAt: 'desc' },
    include: {
      employee: { select: { id: true, nik: true, fullName: true, division: true } },
      project: { select: { id: true, code: true, name: true } },
      location: { select: { id: true, code: true, name: true } },
      reviewedBy: { select: { id: true, fullName: true } },
    },
  });

  return NextResponse.json({ corrections });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = createCorrectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid correction payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const employee = await prisma.employee.findUnique({
    where: { userId: auth.session.sub },
    select: { id: true, nik: true, fullName: true, assignedProjectId: true },
  });
  if (!employee) {
    return NextResponse.json(
      { error: 'Profil karyawan belum tertaut pada akun ini.' },
      { status: 404 }
    );
  }

  const workDate = new Date(`${parsed.data.workDate}T12:00:00+07:00`);
  const requestedClockIn = parsed.data.requestedClockIn
    ? new Date(parsed.data.requestedClockIn)
    : null;
  const requestedClockOut = parsed.data.requestedClockOut
    ? new Date(parsed.data.requestedClockOut)
    : null;

  const correction = await prisma.attendanceCorrection.create({
    data: {
      employeeId: employee.id,
      projectId: parsed.data.projectId ?? employee.assignedProjectId,
      locationId: parsed.data.locationId ?? null,
      workDate,
      correctionType: parsed.data.correctionType,
      requestedClockIn,
      requestedClockOut,
      requestedOvertimeMinutes: parsed.data.requestedOvertimeMinutes,
      reason: parsed.data.reason,
      status: 'PENDING',
    },
    include: {
      employee: { select: { id: true, nik: true, fullName: true, division: true } },
      project: { select: { id: true, code: true, name: true } },
      location: { select: { id: true, code: true, name: true } },
    },
  });

  return NextResponse.json({ correction }, { status: 201 });
}
