import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { computeMonthlyAttendanceRecap } from '@/lib/attendanceRecap';

function getCurrentJakartaPeriod(): string {
  const jakartaNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return jakartaNow.toISOString().slice(0, 7);
}

function escapeCsv(val: string | number): string {
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: NextRequest) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const rawPeriod = searchParams.get('period');
  const period =
    rawPeriod && /^\d{4}-\d{2}$/.test(rawPeriod) ? rawPeriod : getCurrentJakartaPeriod();
  const division = searchParams.get('division') || undefined;
  const locationId = searchParams.get('locationId') || undefined;
  const format = searchParams.get('format');
  const scope = searchParams.get('scope');

  const isExecutiveOrHr = auth.session.role === 'HR_ADMIN' || auth.session.role === 'DIRECTOR';
  let scopedEmployeeId: string | undefined;

  if (!isExecutiveOrHr || scope === 'self') {
    const emp = await prisma.employee.findUnique({
      where: { userId: auth.session.sub },
      select: { id: true },
    });
    if (!emp) {
      return NextResponse.json({
        period,
        workingDaysElapsed: 0,
        rows: [],
      });
    }
    scopedEmployeeId = emp.id;
  }

  const recap = await computeMonthlyAttendanceRecap({
    period,
    division: scopedEmployeeId ? undefined : division,
    locationId,
    employeeId: scopedEmployeeId,
  });

  if (format === 'csv') {
    if (!isExecutiveOrHr) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    const headers = [
      'NIK',
      'Nama',
      'Divisi',
      'Hari Kerja',
      'Hadir',
      'Pasangan Lengkap',
      'Tanpa Clock-Out',
      'Terlambat (Hari)',
      'Total Telat (Menit)',
      'Jam Kerja',
      'Lembur (Jam)',
      'Cuti Disetujui',
      'Alpha',
      'Anomali',
      'Est. Tunjangan Site (IDR)',
      'Est. Upah Lembur (IDR)',
      'Est. Potongan Alpha (IDR)',
    ];
    const csvLines = [
      headers.map(escapeCsv).join(','),
      ...recap.rows.map((r) =>
        [
          r.nik,
          r.fullName,
          r.division,
          r.workingDaysElapsed,
          r.presentDays,
          r.completePairs,
          r.missingClockOutDays,
          r.lateDays,
          r.totalLateMinutes,
          r.totalWorkedHours,
          r.overtimeHours,
          r.approvedLeaveDays,
          r.absentDays,
          r.anomalyCount,
          r.estimatedSiteAllowance,
          r.estimatedOvertimePay,
          r.estimatedDeduction,
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];

    return new NextResponse(csvLines.join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="rekap-absensi-pt-ssa-${period}.csv"`,
      },
    });
  }

  return NextResponse.json(recap);
}
