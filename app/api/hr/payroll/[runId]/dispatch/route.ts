import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { enqueueOutboxEvent, dispatchOutboxById } from '@/lib/webhook';

function formatBirthDatePassword(date: Date): string {
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = String(date.getUTCFullYear());
  return `${dd}${mm}${yyyy}`;
}

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ runId: string }> }
) {
  const auth = await requireApiSession(['HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const { runId } = await context.params;
  const run = await prisma.payrollRun.findUnique({
    where: { id: runId },
    include: {
      payslips: {
        include: { employee: true },
      },
    },
  });

  if (!run) {
    return NextResponse.json({ error: 'PayrollRun not found' }, { status: 404 });
  }

  const outboxIds = await prisma.$transaction(async (tx) => {
    const ids: string[] = [];

    for (const slip of run.payslips) {
      const idempotencyKey = `payroll-slip-${slip.id}-${randomUUID()}`;
      const outbox = await enqueueOutboxEvent(tx, {
        eventType: 'hr.payroll_dispatched',
        projectId: slip.employee.assignedProjectId,
        aggregateType: 'Payslip',
        aggregateId: slip.id,
        idempotencyKey,
        payload: {
          payrollRunId: run.id,
          payslipId: slip.id,
          period: run.period,
          employeeId: slip.employee.id,
          employeeNik: slip.employee.nik,
          employeeName: slip.employee.fullName,
          employeeEmail: slip.employee.email,
          grossSalary: Number(slip.grossSalary),
          deductions: Number(slip.deductions),
          netSalary: Number(slip.netSalary),
          pdfPasswordHint: 'DDMMYYYY',
          pdfPassword: formatBirthDatePassword(slip.employee.birthDate),
        },
      });
      ids.push(outbox.id);
    }

    await tx.payrollRun.update({
      where: { id: run.id },
      data: { status: 'DISPATCHED' },
    });

    await tx.auditLog.create({
      data: {
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'PAYROLL_DISPATCH_QUEUED',
        entityType: 'PayrollRun',
        entityId: run.id,
        metadata: { period: run.period, slipCount: run.payslips.length },
      },
    });

    return ids;
  });

  const dispatchResults = [];
  for (const id of outboxIds) {
    dispatchResults.push(await dispatchOutboxById(id));
  }

  return NextResponse.json({
    payrollRunId: run.id,
    queuedCount: outboxIds.length,
    dispatchResults,
  });
}
