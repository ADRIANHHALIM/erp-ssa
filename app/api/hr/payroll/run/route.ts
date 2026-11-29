import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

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

  const payslipRows = employees.map((emp) => {
    const grossSalary = Math.round(Number(emp.baseSalary));
    const bpjsKesehatan = Math.round(grossSalary * 0.01);
    const bpjsTk = Math.round(grossSalary * 0.03);
    const pph21Est = Math.round(Math.max(0, grossSalary - 4500000) * 0.05);
    const deductions = bpjsKesehatan + bpjsTk + pph21Est;
    const netSalary = grossSalary - deductions;

    return {
      employeeId: emp.id,
      grossSalary,
      deductions,
      netSalary,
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

  return NextResponse.json({ payrollRun: run }, { status: 201 });
}
