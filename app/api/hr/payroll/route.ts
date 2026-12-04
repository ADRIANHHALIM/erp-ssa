import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const auth = await requireApiSession(['HR_ADMIN', 'WORKER']);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const rawPeriod = searchParams.get('period');
  const periodFilter = rawPeriod && /^\d{4}-\d{2}$/.test(rawPeriod) ? rawPeriod : null;

  let workerEmployeeId: string | null = null;
  if (auth.session.role === 'WORKER') {
    const emp = await prisma.employee.findUnique({
      where: { userId: auth.session.sub },
      select: { id: true },
    });
    workerEmployeeId = emp?.id ?? null;
  }

  const [allPeriods, runs] = await Promise.all([
    prisma.payrollRun.findMany({
      select: { period: true },
      orderBy: { period: 'desc' },
      distinct: ['period'],
    }),
    prisma.payrollRun.findMany({
      where: periodFilter ? { period: periodFilter } : undefined,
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
    }),
  ]);

  return NextResponse.json({
    availablePeriods: allPeriods.map((r) => r.period),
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
