import prisma from '@/lib/prisma';

export interface EmployeeRecapRow {
  employeeId: string;
  nik: string;
  fullName: string;
  division: string;
  jobTitle: string;
  baseSalary: number;
  workingDaysElapsed: number;
  presentDays: number;
  completePairs: number;
  missingClockOutDays: number;
  lateDays: number;
  totalLateMinutes: number;
  totalWorkedHours: number;
  overtimeHours: number;
  approvedLeaveDays: number;
  absentDays: number;
  anomalyCount: number;
  estimatedSiteAllowance: number;
  estimatedOvertimePay: number;
  estimatedDeduction: number;
}

export interface MonthlyRecapResult {
  period: string;
  workingDaysElapsed: number;
  rows: EmployeeRecapRow[];
}

function toWibDateStr(date: Date): string {
  return new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function getMonthWeekdaysElapsed(period: string): {
  monthStartUtc: Date;
  monthEndUtc: Date;
  weekdays: string[];
} {
  const [yearStr, monthStr] = period.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const monthStartUtc = new Date(`${period}-01T00:00:00+07:00`);
  const lastDayPadded = String(daysInMonth).padStart(2, '0');
  const monthEndUtc = new Date(`${period}-${lastDayPadded}T23:59:59.999+07:00`);

  const todayWib = toWibDateStr(new Date());
  const weekdays: string[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${period}-${String(day).padStart(2, '0')}`;
    if (dateStr > todayWib) break;
    const dow = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
    if (dow >= 1 && dow <= 5) {
      weekdays.push(dateStr);
    }
  }

  return { monthStartUtc, monthEndUtc, weekdays };
}

export async function computeMonthlyAttendanceRecap(params: {
  period: string;
  division?: string;
  locationId?: string;
  employeeId?: string;
}): Promise<MonthlyRecapResult> {
  const { period, division, locationId, employeeId } = params;
  const { monthStartUtc, monthEndUtc, weekdays: rawWeekdays } = getMonthWeekdaysElapsed(period);

  const holidays = await prisma.publicHoliday.findMany({
    where: {
      holidayDate: { startsWith: `${period}-` },
    },
    select: { holidayDate: true },
  });
  const holidaySet = new Set(holidays.map((h) => h.holidayDate));
  const weekdays = rawWeekdays.filter((d) => !holidaySet.has(d));
  const weekdaySet = new Set(weekdays);

  const employees = await prisma.employee.findMany({
    where: {
      ...(division ? { division } : {}),
      ...(employeeId ? { id: employeeId } : {}),
    },
    orderBy: { nik: 'asc' },
    select: {
      id: true,
      nik: true,
      fullName: true,
      division: true,
      jobTitle: true,
      baseSalary: true,
    },
  });

  if (employees.length === 0) {
    return { period, workingDaysElapsed: weekdays.length, rows: [] };
  }

  const empIds = employees.map((e) => e.id);

  const [logs, corrections, leaves] = await Promise.all([
    prisma.attendanceLog.findMany({
      where: {
        employeeId: { in: empIds },
        serverTimestamp: { gte: monthStartUtc, lte: monthEndUtc },
        ...(locationId ? { locationId } : {}),
      },
      orderBy: { serverTimestamp: 'asc' },
      select: {
        employeeId: true,
        type: true,
        shiftStatus: true,
        lateMinutes: true,
        overtimeMinutes: true,
        anomalyFlags: true,
        serverTimestamp: true,
      },
    }),
    prisma.attendanceCorrection.findMany({
      where: {
        employeeId: { in: empIds },
        status: 'APPROVED',
        workDate: { gte: monthStartUtc, lte: monthEndUtc },
      },
      select: {
        employeeId: true,
        workDate: true,
        correctionType: true,
        requestedOvertimeMinutes: true,
      },
    }),
    prisma.leaveRequest.findMany({
      where: {
        employeeId: { in: empIds },
        status: 'APPROVED',
        startDate: { lte: monthEndUtc },
        endDate: { gte: monthStartUtc },
      },
      select: {
        employeeId: true,
        leaveType: true,
        startDate: true,
        endDate: true,
      },
    }),
  ]);

  const rows: EmployeeRecapRow[] = employees.map((emp) => {
    const empLogs = logs.filter((l) => l.employeeId === emp.id);
    const empCorrs = corrections.filter((c) => c.employeeId === emp.id);
    const empLeaves = leaves.filter((lv) => lv.employeeId === emp.id);

    const byDay = new Map<
      string,
      {
        clockIn: Date | null;
        clockOut: Date | null;
        late: boolean;
        lateMinutes: number;
        overtimeMinutes: number;
        anomalies: number;
      }
    >();

    for (const l of empLogs) {
      const dayKey = toWibDateStr(l.serverTimestamp);
      const entry = byDay.get(dayKey) ?? {
        clockIn: null,
        clockOut: null,
        late: false,
        lateMinutes: 0,
        overtimeMinutes: 0,
        anomalies: 0,
      };
      if (l.type === 'CLOCK_IN') {
        if (!entry.clockIn) entry.clockIn = l.serverTimestamp;
        if (l.shiftStatus === 'LATE' || l.lateMinutes > 0) {
          entry.late = true;
          entry.lateMinutes = Math.max(entry.lateMinutes, l.lateMinutes);
        }
      } else if (l.type === 'CLOCK_OUT') {
        entry.clockOut = l.serverTimestamp;
        entry.overtimeMinutes += l.overtimeMinutes;
      }
      if (l.anomalyFlags.length > 0) {
        entry.anomalies += l.anomalyFlags.length;
      }
      byDay.set(dayKey, entry);
    }

    let presentDays = 0;
    let completePairs = 0;
    let missingClockOutDays = 0;
    let lateDays = 0;
    let totalLateMinutes = 0;
    let totalWorkedHoursRaw = 0;
    let totalOvertimeMinutes = 0;
    let anomalyCount = 0;
    const presentDateSet = new Set<string>();

    for (const [dayKey, dayData] of byDay.entries()) {
      presentDateSet.add(dayKey);
      presentDays++;
      if (dayData.clockIn && dayData.clockOut) {
        completePairs++;
        const diffHours = Math.max(
          0,
          (dayData.clockOut.getTime() - dayData.clockIn.getTime()) / 3_600_000
        );
        totalWorkedHoursRaw += diffHours;
      } else if (dayData.clockIn && !dayData.clockOut) {
        missingClockOutDays++;
      }
      if (dayData.late) {
        lateDays++;
        totalLateMinutes += dayData.lateMinutes;
      }
      totalOvertimeMinutes += dayData.overtimeMinutes;
      anomalyCount += dayData.anomalies;
    }

    for (const corr of empCorrs) {
      const dayKey = toWibDateStr(corr.workDate);
      if (
        corr.correctionType === 'MISSED_CLOCK_IN' ||
        corr.correctionType === 'MISSED_CLOCK_OUT' ||
        corr.correctionType === 'SITE_OVERRIDE'
      ) {
        if (!presentDateSet.has(dayKey)) {
          presentDateSet.add(dayKey);
          presentDays++;
          completePairs++;
        } else if (corr.correctionType === 'MISSED_CLOCK_OUT' && missingClockOutDays > 0) {
          missingClockOutDays--;
          completePairs++;
        }
      }
      if (corr.requestedOvertimeMinutes > 0) {
        totalOvertimeMinutes += corr.requestedOvertimeMinutes;
      }
    }

    let approvedLeaveDays = 0;
    const coveredWeekdays = new Set<string>();
    for (const d of presentDateSet) {
      if (weekdaySet.has(d)) coveredWeekdays.add(d);
    }

    for (const dayStr of weekdays) {
      if (presentDateSet.has(dayStr)) continue;
      const matchingLeave = empLeaves.find((lv) => {
        const startStr = toWibDateStr(lv.startDate);
        const endStr = toWibDateStr(lv.endDate);
        return dayStr >= startStr && dayStr <= endStr;
      });
      if (matchingLeave) {
        coveredWeekdays.add(dayStr);
        if (
          matchingLeave.leaveType === 'PERMIT_TO_WORK' ||
          matchingLeave.leaveType === 'SITE_ASSIGNMENT'
        ) {
          presentDays++;
        } else {
          approvedLeaveDays++;
        }
      }
    }

    const absentDays = Math.max(0, weekdays.length - coveredWeekdays.size);
    const overtimeHours = Number((totalOvertimeMinutes / 60).toFixed(2));
    const totalWorkedHours = Number(totalWorkedHoursRaw.toFixed(2));
    const baseSalary = Math.round(Number(emp.baseSalary));

    const estimatedSiteAllowance = presentDays * 75_000;
    const estimatedOvertimePay = Math.round((baseSalary / 173) * overtimeHours * 1.5);
    const estimatedDeduction = Math.round((baseSalary / 22) * absentDays);

    return {
      employeeId: emp.id,
      nik: emp.nik,
      fullName: emp.fullName,
      division: emp.division,
      jobTitle: emp.jobTitle,
      baseSalary,
      workingDaysElapsed: weekdays.length,
      presentDays,
      completePairs,
      missingClockOutDays,
      lateDays,
      totalLateMinutes,
      totalWorkedHours,
      overtimeHours,
      approvedLeaveDays,
      absentDays,
      anomalyCount,
      estimatedSiteAllowance,
      estimatedOvertimePay,
      estimatedDeduction,
    };
  });

  return {
    period,
    workingDaysElapsed: weekdays.length,
    rows,
  };
}
