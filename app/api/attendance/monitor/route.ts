import { NextResponse } from 'next/server';
import { requireApiSession } from '@/lib/auth';
import prisma from '@/lib/prisma';
import {
  formatWibTime,
  getWibDayBoundsUtc,
  getWibParts,
  isWibWeekend,
} from '@/lib/worldTime';

type MonitorStatusFilter = 'ALL' | 'PRESENT' | 'NOT_YET' | 'HSE_WARNING';

function parseHhmmToMinutes(hhmm?: string | null, fallback = 17 * 60): number {
  if (!hhmm) return fallback;
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return fallback;
  return Number(m[1]) * 60 + Number(m[2]);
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
  const now = new Date();
  const todayParts = getWibParts(now);
  const dateStr =
    rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayParts.isoDate;
  const divisionFilter = searchParams.get('division');
  const projectFilter = searchParams.get('projectId');
  const rawStatus = searchParams.get('status') ?? 'ALL';
  const statusFilter: MonitorStatusFilter =
    rawStatus === 'PRESENT' || rawStatus === 'NOT_YET' || rawStatus === 'HSE_WARNING'
      ? rawStatus
      : 'ALL';

  const { startUtc: dayStart, endUtc: dayEnd } = getWibDayBoundsUtc(dateStr);

  const [employees, dayLogs, projects, approvedLeaves, holiday, locations] = await Promise.all([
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
    prisma.leaveRequest.findMany({
      where: {
        status: 'APPROVED',
        startDate: { lte: dayEnd },
        endDate: { gte: dayStart },
      },
      select: { employeeId: true, leaveType: true },
    }),
    prisma.publicHoliday.findFirst({
      where: { holidayDate: dateStr },
      select: { name: true },
    }),
    prisma.attendanceLocation.findMany({
      select: { id: true, shiftEnd: true },
    }),
  ]);

  const leaveByEmployee = new Map(
    approvedLeaves.map((l) => [l.employeeId, l.leaveType])
  );
  const shiftEndByLocation = new Map(
    locations.map((loc) => [loc.id, parseHhmmToMinutes(loc.shiftEnd, 17 * 60)])
  );
  const nowMinutesWib = todayParts.hour * 60 + todayParts.minute;
  const isSelectedToday = dateStr === todayParts.isoDate;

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
    const hasCheckedOut = checkOutLog !== null;
    const hasHseWarning = hseStatus !== 'VALID' || empLogs.some((l) => l.hseWarning);
    const leaveType = leaveByEmployee.get(emp.id) ?? null;
    const onLeaveOrPtw = !hasCheckedIn && leaveType !== null;
    const workedMinutesSoFar = checkInLog
      ? Math.max(
          0,
          Math.round(
            ((checkOutLog ? checkOutLog.serverTimestamp.getTime() : now.getTime()) -
              checkInLog.serverTimestamp.getTime()) /
              60_000
          )
        )
      : 0;
    const shiftEndMin =
      (checkInLog?.locationId ? shiftEndByLocation.get(checkInLog.locationId) : undefined) ??
      17 * 60;
    const missingClockOut =
      hasCheckedIn &&
      !hasCheckedOut &&
      (!isSelectedToday || nowMinutesWib > shiftEndMin + 120);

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
      attendanceStatus: hasCheckedIn
        ? ('PRESENT' as const)
        : onLeaveOrPtw
        ? ('ON_LEAVE' as const)
        : ('NOT_YET' as const),
      leaveType,
      onLeaveOrPtw,
      workedMinutesSoFar,
      missingClockOut,
      hasCheckedIn,
      hasCheckedOut,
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

  // Surface checked-in employees (most recent check-in/out first) at the top of the roster
  fullRoster.sort((a, b) => {
    const rank = (row: (typeof fullRoster)[number]) =>
      row.hasCheckedIn ? 0 : row.onLeaveOrPtw ? 1 : 2;
    const rankDiff = rank(a) - rank(b);
    if (rankDiff !== 0) return rankDiff;
    if (a.hasCheckedIn && b.hasCheckedIn) {
      const aTs = a.latestLog ? new Date(a.latestLog.serverTimestamp).getTime() : 0;
      const bTs = b.latestLog ? new Date(b.latestLog.serverTimestamp).getTime() : 0;
      if (bTs !== aTs) return bTs - aTs;
    }
    const divDiff = a.division.localeCompare(b.division);
    return divDiff !== 0 ? divDiff : a.fullName.localeCompare(b.fullName);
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
    serverTime: {
      wibDate: todayParts.isoDate,
      wibTime: formatWibTime(now, true),
      isHoliday: Boolean(holiday),
      holidayName: holiday?.name ?? null,
      isWeekend: isWibWeekend(dayStart),
    },
    byDivision,
    roster: filteredRoster,
    recentLogs,
    projects,
  });
}
