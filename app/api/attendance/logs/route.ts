import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('projectId');
  const scope = searchParams.get('scope');
  const rawPeriod = searchParams.get('period');
  const period = rawPeriod && /^\d{4}-\d{2}$/.test(rawPeriod) ? rawPeriod : null;

  let periodBounds: { gte: Date; lte: Date } | undefined;
  if (period) {
    const [y, m] = period.split('-').map(Number);
    const lastDay = String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0');
    periodBounds = {
      gte: new Date(`${period}-01T00:00:00+07:00`),
      lte: new Date(`${period}-${lastDay}T23:59:59.999+07:00`),
    };
  }

  try {
    let scopedEmployeeId: string | null = null;
    if (scope === 'self' || auth.session.role === 'WORKER') {
      const emp = await prisma.employee.findUnique({
        where: { userId: auth.session.sub },
        select: { id: true },
      });
      if (!emp) {
        return NextResponse.json({ logs: [] });
      }
      scopedEmployeeId = emp.id;
    }

    const logs = await prisma.attendanceLog.findMany({
      where: {
        ...(projectId ? { projectId } : {}),
        ...(scopedEmployeeId ? { employeeId: scopedEmployeeId } : {}),
        ...(periodBounds ? { serverTimestamp: periodBounds } : {}),
      },
      orderBy: { serverTimestamp: 'desc' },
      take: period ? 100 : 40,
      include: {
        employee: {
          select: {
            id: true,
            nik: true,
            fullName: true,
            jobTitle: true,
            hseCertName: true,
            hseCertExpiry: true,
          },
        },
        project: {
          select: { id: true, code: true, name: true },
        },
      },
    });

    return NextResponse.json({
      logs: logs.map((l) => ({
        ...l,
        lat: Number(l.lat),
        lng: Number(l.lng),
        distanceM: Number(l.distanceM),
        livenessScore: Number(l.livenessScore),
      })),
    });
  } catch (err) {
    console.error('[attendance/logs] Failed to load logs:', err);
    return NextResponse.json(
      { error: 'Gagal memuat riwayat absensi.' },
      { status: 500 }
    );
  }
}
