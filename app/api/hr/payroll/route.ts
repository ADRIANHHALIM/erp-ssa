import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

export async function GET() {
  const auth = await requireApiSession(['HR_ADMIN', 'WORKER']);
  if (auth.errorResponse) return auth.errorResponse;

  let workerEmployeeId: string | null = null;
  if (auth.session.role === 'WORKER') {
    const emp = await prisma.employee.findUnique({
      where: { userId: auth.session.sub },
      select: { id: true },
    });
    workerEmployeeId = emp?.id ?? null;
  }

  const runs = await prisma.payrollRun.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      createdBy: { select: { fullName: true } },
      payslips: {
        where: workerEmployeeId ? { employeeId: workerEmployeeId } : undefined,
        include: {
          employee: {
            select: {
              id: true,
              nik: true,
              fullName: true,
              division: true,
              jobTitle: true,
              bankAccount: true,
            },
          },
        },
        orderBy: { employee: { nik: 'asc' } },
      },
    },
  });

  return NextResponse.json({
    payrollRuns: runs.map((run) => ({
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
    })),
  });
}
