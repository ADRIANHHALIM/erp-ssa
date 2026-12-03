import { NextResponse } from 'next/server';
import { requireApiSession } from '@/lib/auth';
import prisma from '@/lib/prisma';

type MonitorStatusFilter = 'ALL' | 'PRESENT' | 'NOT_YET' | 'HSE_WARNING';

function getJakartaTodayString(): string {
  const jakartaNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return jakartaNow.toISOString().slice(0, 10);
}

function getHseStatus(expiry: Date | null, now: Date): 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' {
  if (!expiry) return 'VALID';
  if (expiry.getTime() < now.getTime()) return 'EXPIRED';
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  if (expiry.getTime() < now.getTime() + thirtyDaysMs) return 'EXPIRING_SOON';
  return 'VALID';
}

export async function GET(request: Request) {
  const auth = await requireApiSession(['HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const rawDate = searchParams.get('date');
  const dateStr = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getJakartaTodayString();
  const divisionFilter = searchParams.get('division');
  const projectFilter = searchParams.get('projectId');
  const rawStatus = searchParams.get('status') ?? 'ALL';
  const statusFilter: MonitorStatusFilter =
    rawStatus === 'PRESENT' || rawStatus === 'NOT_YET' || rawStatus === 'HSE_WARNING'
      ? rawStatus
      : 'ALL';

  const dayStart = new Date(`${dateStr}T00:00:00+07:00`);
  const dayEnd = new Date(`${dateStr}T23:59:59.999+07:00`);
  const now = new Date();

  const [employees, dayLogs, projects] = await Promise.all([
    prisma.employee.findMany({
      where: projectFilter && projectFilter !== 'ALL' ? { assignedProjectId: projectFilter } : undefined,
      include: {
        assignedProject: {
          select: { id: true, code: true, name: true },
        },
      },
      orderBy: [{ division: 'asc' }, { fullName: 'asc' }],
    }),
    prisma.attendanceLog.findMany({
      where: {
        serverTimestamp: { gte: dayStart, lte: dayEnd },
        ...(projectFilter && projectFilter !== 'ALL' ? { projectId: projectFilter } : {}),
      },
      include: {
        project: { select: { id: true, code: true, name: true } },
        employee: {
          select: {
            id: true,
            nik: true,
            fullName: true,
            division: true,
            jobTitle: true,
            hseCertName: true,
            hseCertExpiry: true,
          },
        },
      },
      orderBy: { serverTimestamp: 'asc' },
    }),
    prisma.project.findMany({
      select: { id: true, code: true, name: true },
      orderBy: { code: 'asc' },
    }),
  ]);

  const logsByEmployee = new Map<string, typeof dayLogs>();
  for (const log of dayLogs) {
    const existing = logsByEmployee.get(log.employeeId);
    if (existing) {
      existing.push(log);
    } else {
      logsByEmployee.set(log.employeeId, [log]);
    }
  }

  const fullRoster = employees.map((emp) => {
    const empLogs = logsByEmployee.get(emp.id) ?? [];
    const checkInLog = empLogs.find((l) => l.type === 'CLOCK_IN') ?? null;
    const checkOutLogs = empLogs.filter((l) => l.type === 'CLOCK_OUT');
    const checkOutLog = checkOutLogs.length > 0 ? checkOutLogs[checkOutLogs.length - 1] : null;
    const latestLog = empLogs.length > 0 ? empLogs[empLogs.length - 1] : null;
    const hseStatus = getHseStatus(emp.hseCertExpiry, now);
    const hasCheckedIn = checkInLog !== null || empLogs.length > 0;
    const hasHseWarning = hseStatus !== 'VALID' || empLogs.some((l) => l.hseWarning);

    return {
      employeeId: emp.id,
      nik: emp.nik,
      fullName: emp.fullName,
      division: emp.division,
      jobTitle: emp.jobTitle,
      assignedProject: emp.assignedProject,
      hseCertName: emp.hseCertName,
      hseCertExpiry: emp.hseCertExpiry ? emp.hseCertExpiry.toISOString() : null,
      hseStatus,
      hasHseWarning,
      attendanceStatus: hasCheckedIn ? ('PRESENT' as const) : ('NOT_YET' as const),
      hasCheckedIn,
      hasCheckedOut: checkOutLog !== null,
      checkInAt: checkInLog ? checkInLog.serverTimestamp.toISOString() : null,
      checkOutAt: checkOutLog ? checkOutLog.serverTimestamp.toISOString() : null,
      latestLog: latestLog
        ? {
            id: latestLog.id,
            type: latestLog.type,
            serverTimestamp: latestLog.serverTimestamp.toISOString(),
            distanceM: Number(latestLog.distanceM),
            withinGeofence: latestLog.withinGeofence,
            livenessScore: Number(latestLog.livenessScore),
            shiftStatus: latestLog.shiftStatus,
            lateMinutes: latestLog.lateMinutes,
            overtimeMinutes: latestLog.overtimeMinutes,
            anomalyFlags: latestLog.anomalyFlags,
            locationName: latestLog.locationName,
            hseWarning: latestLog.hseWarning,
            photoUrl: latestLog.photoUrl,
            project: latestLog.project,
          }
        : null,
    };
  });

  const divisionMap = new Map<
    string,
    { division: string; total: number; present: number; notYet: number; hseWarning: number }
  >();
  for (const row of fullRoster) {
    const entry = divisionMap.get(row.division) ?? {
      division: row.division,
      total: 0,
      present: 0,
      notYet: 0,
      hseWarning: 0,
    };
    entry.total += 1;
    if (row.hasCheckedIn) {
      entry.present += 1;
    } else {
      entry.notYet += 1;
    }
    if (row.hasHseWarning) {
      entry.hseWarning += 1;
    }
    divisionMap.set(row.division, entry);
  }

  const byDivision = Array.from(divisionMap.values()).sort((a, b) =>
    a.division.localeCompare(b.division)
  );

  const totalEmployees = fullRoster.length;
  const presentCount = fullRoster.filter((r) => r.hasCheckedIn).length;
  const notYetCount = totalEmployees - presentCount;
  const hseWarningCount = fullRoster.filter((r) => r.hasHseWarning).length;
  const attendanceRatePct =
    totalEmployees > 0 ? Math.round((presentCount / totalEmployees) * 100) : 0;

  const filteredRoster = fullRoster.filter((row) => {
    if (divisionFilter && divisionFilter !== 'ALL' && row.division !== divisionFilter) {
      return false;
    }
    if (statusFilter === 'PRESENT' && !row.hasCheckedIn) return false;
    if (statusFilter === 'NOT_YET' && row.hasCheckedIn) return false;
    if (statusFilter === 'HSE_WARNING' && !row.hasHseWarning) return false;
    return true;
  });

  const recentLogs = [...dayLogs]
    .reverse()
    .filter((log) => {
      if (divisionFilter && divisionFilter !== 'ALL' && log.employee.division !== divisionFilter) {
        return false;
      }
      return true;
    })
    .map((log) => ({
      id: log.id,
      type: log.type,
      lat: Number(log.lat),
      lng: Number(log.lng),
      distanceM: Number(log.distanceM),
      withinGeofence: log.withinGeofence,
      livenessScore: Number(log.livenessScore),
      hseWarning: log.hseWarning,
      photoUrl: log.photoUrl,
      serverTimestamp: log.serverTimestamp.toISOString(),
      employee: log.employee,
      project: log.project,
    }));

  return NextResponse.json({
    summary: {
      date: dateStr,
      totalEmployees,
      presentCount,
      notYetCount,
      hseWarningCount,
      attendanceRatePct,
    },
    byDivision,
    roster: filteredRoster,
    recentLogs,
    projects,
  });
}
