import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('projectId');

  let workerEmployeeId: string | null = null;
  if (auth.session.role === 'WORKER') {
    const emp = await prisma.employee.findUnique({
      where: { userId: auth.session.sub },
      select: { id: true },
    });
    workerEmployeeId = emp?.id ?? null;
  }

  const logs = await prisma.attendanceLog.findMany({
    where: {
      ...(projectId ? { projectId } : {}),
      ...(workerEmployeeId ? { employeeId: workerEmployeeId } : {}),
    },
    orderBy: { serverTimestamp: 'desc' },
    take: 40,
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
}
