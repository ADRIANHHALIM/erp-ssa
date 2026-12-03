import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession, signAttendanceEmbedToken } from '@/lib/auth';

const embedTokenSchema = z.object({
  projectId: z.string().uuid(),
  employeeId: z.string().uuid().optional(),
});

export async function POST(request: NextRequest) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }
  const parsed = embedTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid projectId is required' }, { status: 400 });
  }

  try {
    const project = await prisma.project.findUnique({
      where: { id: parsed.data.projectId },
    });
    if (!project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    if (parsed.data.employeeId && auth.session.role !== 'HR_ADMIN') {
      return NextResponse.json(
        { error: 'Forbidden: hanya HR Admin yang dapat mengganti profil karyawan.' },
        { status: 403 }
      );
    }

    let employee = null;
    let isDemoImpersonation = false;

    if (parsed.data.employeeId && auth.session.role === 'HR_ADMIN') {
      employee = await prisma.employee.findUnique({
        where: { id: parsed.data.employeeId },
      });
      isDemoImpersonation = employee !== null && employee.userId !== auth.session.sub;
    }

    if (!employee) {
      employee = await prisma.employee.findUnique({
        where: { userId: auth.session.sub },
      });
    }

    if (!employee) {
      return NextResponse.json(
        { error: 'Profil karyawan belum tertaut pada akun ini.' },
        { status: 404 }
      );
    }

    const jakartaNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const jakartaDateStr = jakartaNow.toISOString().slice(0, 10);
    const todayStartUtc = new Date(`${jakartaDateStr}T00:00:00+07:00`);
    const todayEndUtc = new Date(`${jakartaDateStr}T23:59:59.999+07:00`);

    const [locations, todayLogs] = await Promise.all([
      prisma.attendanceLocation.findMany({
        where: { isActive: true },
        orderBy: { code: 'asc' },
        select: {
          id: true,
          code: true,
          name: true,
          projectId: true,
          latitude: true,
          longitude: true,
          radiusM: true,
          shiftStart: true,
          shiftEnd: true,
          lateToleranceM: true,
        },
      }),
      prisma.attendanceLog.findMany({
        where: {
          employeeId: employee.id,
          serverTimestamp: { gte: todayStartUtc, lte: todayEndUtc },
        },
        orderBy: { serverTimestamp: 'asc' },
        select: { type: true, serverTimestamp: true },
      }),
    ]);

    const clockInLog = todayLogs.find((l) => l.type === 'CLOCK_IN');
    const clockOutLog = todayLogs.find((l) => l.type === 'CLOCK_OUT');

    const contextPayload = {
      sub: auth.session.sub,
      employeeId: employee.id,
      employeeNik: employee.nik,
      fullName: employee.fullName,
      role: auth.session.role,
      projectId: project.id,
      projectCode: project.code,
      projectName: project.name,
      geofence: {
        lat: Number(project.siteLat),
        lng: Number(project.siteLng),
        radiusM: Math.max(100, project.geofenceRadiusM),
      },
      locations,
      todayStatus: {
        hasClockIn: Boolean(clockInLog),
        clockInAt: clockInLog ? clockInLog.serverTimestamp.toISOString() : null,
        hasClockOut: Boolean(clockOutLog),
        clockOutAt: clockOutLog ? clockOutLog.serverTimestamp.toISOString() : null,
      },
      hseCertName: employee.hseCertName,
      hseCertExpiry: employee.hseCertExpiry ? employee.hseCertExpiry.toISOString() : null,
      isDemoImpersonation,
    };

    const token = await signAttendanceEmbedToken(contextPayload);

    return NextResponse.json({
      token,
      context: contextPayload,
    });
  } catch (err) {
    console.error('[embed-token] Failed to generate attendance embed token:', err);
    return NextResponse.json(
      { error: 'Gagal menyiapkan sesi absensi. Silakan coba lagi.' },
      { status: 500 }
    );
  }
}
