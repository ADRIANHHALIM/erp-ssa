import { NextRequest, NextResponse } from 'next/server';
import { randomInt, randomUUID } from 'crypto';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession, signAttendanceEmbedToken } from '@/lib/auth';

const embedTokenSchema = z.object({
  projectId: z.string().uuid(),
  employeeId: z.string().uuid().optional(),
});

type LivenessDir = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

function generateShuffledSequence(): LivenessDir[] {
  const dirs: LivenessDir[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
  for (let i = dirs.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
  }
  return dirs;
}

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

    const eighteenHoursAgo = new Date(Date.now() - 18 * 60 * 60 * 1000);

    const [locations, recentLogs] = await Promise.all([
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
          hseGatePolicy: true,
        },
      }),
      prisma.attendanceLog.findMany({
        where: {
          employeeId: employee.id,
          serverTimestamp: { gte: eighteenHoursAgo },
        },
        orderBy: { serverTimestamp: 'desc' },
        take: 2,
        select: { type: true, serverTimestamp: true },
      }),
    ]);

    const latestLog = recentLogs[0] ?? null;
    const hasOpenClockIn = latestLog?.type === 'CLOCK_IN';
    const hasRecentClockOut = latestLog?.type === 'CLOCK_OUT';
    const prevClockIn = hasRecentClockOut
      ? recentLogs.find((l) => l.type === 'CLOCK_IN') ?? null
      : null;

    const livenessSequence = generateShuffledSequence();
    const challengeNonce = randomUUID();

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
        hasClockIn: hasOpenClockIn || hasRecentClockOut,
        clockInAt: hasOpenClockIn
          ? latestLog.serverTimestamp.toISOString()
          : prevClockIn
          ? prevClockIn.serverTimestamp.toISOString()
          : null,
        hasClockOut: hasRecentClockOut,
        clockOutAt: hasRecentClockOut ? latestLog.serverTimestamp.toISOString() : null,
      },
      hseCertName: employee.hseCertName,
      hseCertExpiry: employee.hseCertExpiry ? employee.hseCertExpiry.toISOString() : null,
      isDemoImpersonation,
      livenessSequence,
      challengeNonce,
    };

    const token = await signAttendanceEmbedToken(contextPayload);

    return NextResponse.json({
      token,
      context: contextPayload,
      livenessSequence,
      challengeNonce,
    });
  } catch (err) {
    console.error('[embed-token] Failed to generate attendance embed token:', err);
    return NextResponse.json(
      { error: 'Gagal menyiapkan sesi absensi. Silakan coba lagi.' },
      { status: 500 }
    );
  }
}
