import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { computeMonthlyAttendanceRecap } from '@/lib/attendanceRecap';

const runSchema = z.object({
  period: z.string().regex(/^\d{4}-\d{2}$/, 'Period must be YYYY-MM'),
});

export async function POST(request: NextRequest) {
  const auth = await requireApiSession(['HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = runSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Valid period (YYYY-MM) is required.' },
      { status: 400 }
    );
  }

  const employees = await prisma.employee.findMany({ orderBy: { nik: 'asc' } });
  if (employees.length === 0) {
    return NextResponse.json({ error: 'No employees found to run payroll.' }, { status: 400 });
  }

  const recap = await computeMonthlyAttendanceRecap({ period: parsed.data.period });
  const recapByEmp = new Map(recap.rows.map((r) => [r.employeeId, r]));

  const payslipRows = employees.map((emp) => {
    const rec = recapByEmp.get(emp.id);
    const baseSalary = Math.round(Number(emp.baseSalary));
    const presentDays = rec?.presentDays ?? 0;
    const lateDays = rec?.lateDays ?? 0;
    const absentDays = rec?.absentDays ?? 0;
    const approvedLeaveDays = rec?.approvedLeaveDays ?? 0;
    const overtimeHours = rec?.overtimeHours ?? 0;

    const attendanceAllowance = presentDays * 75_000;
    const overtimePay = Math.round((baseSalary / 173) * overtimeHours * 1.5);
    const attendanceDeduction = Math.round((baseSalary / 22) * absentDays);

    const grossSalary = baseSalary + attendanceAllowance + overtimePay;
    const bpjsKesehatan = Math.round(baseSalary * 0.01);
    const bpjsTk = Math.round(baseSalary * 0.03);
    const pph21Est = Math.round(Math.max(0, grossSalary - 4_500_000) * 0.05);
    const deductions = bpjsKesehatan + bpjsTk + pph21Est + attendanceDeduction;
    const netSalary = Math.max(0, grossSalary - deductions);

    return {
      employeeId: emp.id,
      grossSalary,
      deductions,
      netSalary,
      presentDays,
      lateDays,
      absentDays,
      approvedLeaveDays,
      overtimeHours,
      attendanceAllowance,
      overtimePay,
      attendanceDeduction,
    };
  });

  const totalNet = payslipRows.reduce((sum, r) => sum + r.netSalary, 0);

  const run = await prisma.$transaction(async (tx) => {
    const created = await tx.payrollRun.create({
      data: {
        period: parsed.data.period,
        status: 'FINALIZED',
        totalNet,
        createdById: auth.session.sub,
        payslips: {
          create: payslipRows,
        },
      },
      include: {
        payslips: {
          include: {
            employee: { select: { nik: true, fullName: true } },
          },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'PAYROLL_RUN_FINALIZED',
        entityType: 'PayrollRun',
        entityId: created.id,
        metadata: {
          period: parsed.data.period,
          employeeCount: payslipRows.length,
          totalNet,
        },
      },
    });

    return created;
  });

  return NextResponse.json(
    {
      payrollRun: {
        ...run,
        totalNet: Number(run.totalNet),
        payslips: run.payslips.map((p) => ({
          ...p,
          grossSalary: Number(p.grossSalary),
          deductions: Number(p.deductions),
          netSalary: Number(p.netSalary),
          attendanceAllowance: Number(p.attendanceAllowance),
          overtimePay: Number(p.overtimePay),
          attendanceDeduction: Number(p.attendanceDeduction),
        })),
      },
    },
    { status: 201 }
  );
}
