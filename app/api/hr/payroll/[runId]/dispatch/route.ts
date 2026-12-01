import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { enqueueOutboxEvent, dispatchOutboxById } from '@/lib/webhook';
import { buildPayslipPdfBuffer } from '@/lib/payslipPdf';
import { sendPortalEmail } from '@/lib/mailer';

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

  const emailResults = [];
  for (const slip of run.payslips) {
    const toEmail =
      slip.employee.email ?? `${slip.employee.nik.toLowerCase()}@ptssa.co.id`;
    const grossSalary = Number(slip.grossSalary);
    const bpjsKesehatan = Math.round(grossSalary * 0.01);
    const bpjsTk = Math.round(grossSalary * 0.03);
    const pph21Est = Math.round(Math.max(0, grossSalary - 4500000) * 0.05);
    const deductions = Number(slip.deductions);
    const netSalary = Number(slip.netSalary);

    const pdfBuf = buildPayslipPdfBuffer({
      period: run.period,
      nik: slip.employee.nik,
      fullName: slip.employee.fullName,
      division: slip.employee.division,
      jobTitle: slip.employee.jobTitle,
      bankAccount: slip.employee.bankAccount,
      grossSalary,
      bpjsKesehatan,
      bpjsTk,
      pph21Est,
      deductions,
      netSalary,
    });

    const mailRes = await sendPortalEmail({
      projectId: slip.employee.assignedProjectId,
      relatedType: 'PAYSLIP',
      relatedId: slip.id,
      toEmail,
      subject: `[PT SSA Payroll] Slip Gaji Periode ${run.period} - ${slip.employee.fullName}`,
      htmlBody: `<p>Yth. <strong>${slip.employee.fullName}</strong> (${slip.employee.nik}),</p><p>Terlampir slip gaji elektronik Anda untuk periode <strong>${run.period}</strong> (Net Take-Home: <strong>Rp ${Math.round(netSalary).toLocaleString('id-ID')}</strong>).</p>`,
      textBody: `Slip gaji PT SSA periode ${run.period} untuk ${slip.employee.fullName} (${slip.employee.nik}). Net: Rp ${Math.round(netSalary).toLocaleString('id-ID')}.`,
      attachments: [
        {
          filename: `SSA-PAYSLIP-${run.period}-${slip.employee.nik}.pdf`,
          content: pdfBuf,
          contentType: 'application/pdf',
        },
      ],
      sentById: auth.session.sub,
    });
    emailResults.push(mailRes);
  }

  return NextResponse.json({
    payrollRunId: run.id,
    queuedCount: outboxIds.length,
    dispatchResults,
    emailResults,
  });
}
