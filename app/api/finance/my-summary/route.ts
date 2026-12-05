import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { computeMonthlyAttendanceRecap } from '@/lib/attendanceRecap';
import { getWibParts } from '@/lib/worldTime';

function maskBankAccount(raw: string | null): string {
  if (!raw) return 'N/A';
  if (raw.length <= 6) return raw;
  return `${raw.slice(0, raw.length - 4).replace(/\d(?=\d{2})/g, '*')}${raw.slice(-4)}`;
}

export async function GET() {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;
  if (auth.session.role === 'VENDOR') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const employee = await prisma.employee.findUnique({
    where: { userId: auth.session.sub },
    include: {
      assignedProject: { select: { id: true, code: true, name: true } },
    },
  });

  if (!employee) {
    return NextResponse.json(
      { error: 'Profil karyawan belum tertaut pada akun ini.' },
      { status: 404 }
    );
  }

  const currentWibMonth = getWibParts().period;

  const [payslips, expenseClaims, currentRecap, lateLogs] = await Promise.all([
    prisma.payslip.findMany({
      where: { employeeId: employee.id },
      include: {
        payrollRun: { select: { id: true, period: true, status: true, createdAt: true } },
      },
      orderBy: { payrollRun: { period: 'desc' } },
    }),
    prisma.expenseClaim.findMany({
      where: { employeeId: employee.id },
      include: {
        project: { select: { id: true, code: true, name: true } },
        reviewedBy: { select: { fullName: true } },
      },
      orderBy: { expenseDate: 'desc' },
    }),
    computeMonthlyAttendanceRecap({
      period: currentWibMonth,
      employeeId: employee.id,
    }),
    prisma.attendanceLog.findMany({
      where: { employeeId: employee.id, lateMinutes: { gt: 0 } },
      select: { serverTimestamp: true, lateMinutes: true },
    }),
  ]);

  const lateMinutesByPeriod = new Map<string, number>();
  for (const log of lateLogs) {
    const p = getWibParts(log.serverTimestamp).period;
    lateMinutesByPeriod.set(p, (lateMinutesByPeriod.get(p) ?? 0) + log.lateMinutes);
  }

  const baseSalary = Math.round(Number(employee.baseSalary));

  // Deduplicate by period (keep latest payroll run if re-run for UAT)
  const seenPeriods = new Set<string>();
  const uniquePayslips = payslips.filter((p) => {
    if (seenPeriods.has(p.payrollRun.period)) return false;
    seenPeriods.add(p.payrollRun.period);
    return true;
  });

  const paidClaimsByPeriod = new Map<string, number>();
  for (const c of expenseClaims) {
    if (c.status === 'PAID') {
      paidClaimsByPeriod.set(
        c.period,
        (paidClaimsByPeriod.get(c.period) ?? 0) + Number(c.amount)
      );
    }
  }

  let totalGross = 0;
  let totalNet = 0;
  let totalSiteAllowance = 0;
  let totalOvertimePay = 0;
  let totalBpjsKesehatan = 0;
  let totalBpjsTk = 0;
  let totalPph21 = 0;
  let totalAttendanceDeduction = 0;
  let totalPresentDays = 0;
  let totalOvertimeHours = 0;

  let totalLateMinutes = 0;

  const monthlyHistory = uniquePayslips.slice(0, 12).map((p) => {
    const grossSalary = Number(p.grossSalary);
    const deductions = Number(p.deductions);
    const netSalary = Number(p.netSalary);
    const attendanceAllowance = Number(p.attendanceAllowance);
    const overtimePay = Number(p.overtimePay);
    const attendanceDeduction = Number(p.attendanceDeduction);
    const bpjsKesehatan = Math.round(baseSalary * 0.01);
    const bpjsTk = Math.round(baseSalary * 0.03);
    const pph21 = Math.round(Math.max(0, grossSalary - 4_500_000) * 0.05);
    const reimbursementsPaid = paidClaimsByPeriod.get(p.payrollRun.period) ?? 0;
    const lateMinutes = lateMinutesByPeriod.get(p.payrollRun.period) ?? 0;

    totalGross += grossSalary;
    totalNet += netSalary;
    totalSiteAllowance += attendanceAllowance;
    totalOvertimePay += overtimePay;
    totalBpjsKesehatan += bpjsKesehatan;
    totalBpjsTk += bpjsTk;
    totalPph21 += pph21;
    totalAttendanceDeduction += attendanceDeduction;
    totalPresentDays += p.presentDays;
    totalOvertimeHours += p.overtimeHours;
    totalLateMinutes += lateMinutes;

    return {
      payslipId: p.id,
      period: p.payrollRun.period,
      runStatus: p.payrollRun.status,
      dispatchStatus: p.dispatchStatus,
      baseSalary,
      presentDays: p.presentDays,
      lateDays: p.lateDays,
      lateMinutes,
      absentDays: p.absentDays,
      approvedLeaveDays: p.approvedLeaveDays,
      overtimeHours: p.overtimeHours,
      attendanceAllowance,
      overtimePay,
      attendanceDeduction,
      reimbursementsPaid,
      bpjsKesehatan,
      bpjsTk,
      pph21,
      grossSalary,
      deductions,
      netSalary,
    };
  });

  const totalReimbursementsPaid = expenseClaims
    .filter((c) => c.status === 'PAID')
    .reduce((sum, c) => sum + Number(c.amount), 0);

  const pendingReimbursements = expenseClaims
    .filter((c) => c.status === 'PENDING' || c.status === 'APPROVED')
    .reduce((sum, c) => sum + Number(c.amount), 0);

  const mtdRow = currentRecap.rows[0];
  const mtdPresentDays = mtdRow?.presentDays ?? 0;
  const mtdLateDays = mtdRow?.lateDays ?? 0;
  const mtdAbsentDays = mtdRow?.absentDays ?? 0;
  const mtdOvertimeHours = mtdRow?.overtimeHours ?? 0;
  const projectedSiteAllowance = mtdRow?.estimatedSiteAllowance ?? 0;
  const projectedOvertimePay = mtdRow?.estimatedOvertimePay ?? 0;
  const projectedDeduction = mtdRow?.estimatedDeduction ?? 0;
  const projectedGross = baseSalary + projectedSiteAllowance + projectedOvertimePay;
  const projectedStatutory =
    Math.round(baseSalary * 0.01) +
    Math.round(baseSalary * 0.03) +
    Math.round(Math.max(0, projectedGross - 4_500_000) * 0.05);
  const projectedNetSalary = Math.max(0, projectedGross - projectedStatutory - projectedDeduction);

  return NextResponse.json({
    employee: {
      id: employee.id,
      nik: employee.nik,
      fullName: employee.fullName,
      division: employee.division,
      jobTitle: employee.jobTitle,
      baseSalary,
      assignedProjectCode: employee.assignedProject?.code ?? 'HQ-JKT',
      bankAccountMasked: maskBankAccount(employee.bankAccount),
    },
    ytd: {
      totalGross,
      totalNet,
      totalSiteAllowance,
      totalOvertimePay,
      totalReimbursementsPaid,
      totalBpjsKesehatan,
      totalBpjsTk,
      totalPph21,
      totalAttendanceDeduction,
      totalPresentDays,
      totalOvertimeHours: Number(totalOvertimeHours.toFixed(2)),
      totalLateMinutes,
      monthsPaid: monthlyHistory.length,
    },
    rolling12m: {
      totalGross,
      totalNet,
      totalSiteAllowance,
      totalOvertimePay,
      totalReimbursementsPaid,
      totalAttendanceDeduction,
      totalPresentDays,
      totalOvertimeHours: Number(totalOvertimeHours.toFixed(2)),
      totalLateMinutes,
      monthsCount: monthlyHistory.length,
    },
    currentMonthProjection: {
      period: currentWibMonth,
      workingDaysElapsed: currentRecap.workingDaysElapsed,
      presentDays: mtdPresentDays,
      lateDays: mtdLateDays,
      absentDays: mtdAbsentDays,
      overtimeHours: mtdOvertimeHours,
      projectedSiteAllowance,
      projectedOvertimePay,
      projectedDeduction,
      projectedGross,
      projectedNetSalary,
      pendingReimbursements,
    },
    monthlyHistory,
    expenseClaims: expenseClaims.map((c) => ({
      ...c,
      amount: Number(c.amount),
      expenseDate: c.expenseDate.toISOString(),
      reviewedAt: c.reviewedAt ? c.reviewedAt.toISOString() : null,
      paidAt: c.paidAt ? c.paidAt.toISOString() : null,
      createdAt: c.createdAt.toISOString(),
    })),
    annualTaxPreview: {
      taxYear: currentWibMonth.slice(0, 4),
      brutoYtd: totalGross,
      iuranBpjsYtd: totalBpjsKesehatan + totalBpjsTk,
      pph21Ytd: totalPph21,
      takeHomeNetYtd: totalNet + totalReimbursementsPaid,
    },
  });
}
