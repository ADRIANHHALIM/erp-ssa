import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { buildPayslipPdfBuffer } from '@/lib/payslipPdf';

function formatBirthDatePassword(date: Date): string {
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = String(date.getUTCFullYear());
  return `${dd}${mm}${yyyy}`;
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(['HR_ADMIN', 'WORKER']);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const slip = await prisma.payslip.findUnique({
    where: { id },
    include: {
      payrollRun: true,
      employee: true,
    },
  });

  if (!slip) {
    return NextResponse.json({ error: 'Payslip not found' }, { status: 404 });
  }

  if (auth.session.role === 'WORKER' && slip.employee.userId !== auth.session.sub) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const base = Number(slip.employee.baseSalary);
  const gross = Number(slip.grossSalary);
  const bpjsKesehatan = Math.round(base * 0.01);
  const bpjsTk = Math.round(base * 0.03);
  const pph21Est = Math.round(Math.max(0, gross - 4500000) * 0.05);

  const rawPdf = buildPayslipPdfBuffer({
    period: slip.payrollRun.period,
    nik: slip.employee.nik,
    fullName: slip.employee.fullName,
    division: slip.employee.division,
    jobTitle: slip.employee.jobTitle,
    bankAccount: slip.employee.bankAccount,
    grossSalary: gross,
    bpjsKesehatan,
    bpjsTk,
    pph21Est,
    deductions: Number(slip.deductions),
    netSalary: Number(slip.netSalary),
    presentDays: slip.presentDays,
    lateDays: slip.lateDays,
    absentDays: slip.absentDays,
    approvedLeaveDays: slip.approvedLeaveDays,
    overtimeHours: slip.overtimeHours,
    attendanceAllowance: Number(slip.attendanceAllowance),
    overtimePay: Number(slip.overtimePay),
    attendanceDeduction: Number(slip.attendanceDeduction),
  });

  const filename = `payslip-${slip.employee.nik}-${slip.payrollRun.period}.pdf`;
  const stirlingBase = (process.env.STIRLING_PDF_URL || 'http://stirling-pdf:8080').replace(/\/$/, '');
  const password = formatBirthDatePassword(slip.employee.birthDate);

  try {
    const form = new FormData();
    form.append('fileInput', new Blob([new Uint8Array(rawPdf)], { type: 'application/pdf' }), filename);
    form.append('password', password);
    form.append('ownerPassword', password);
    form.append('keyLength', '256');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const stirlingRes = await fetch(`${stirlingBase}/api/v1/security/add-password`, {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (stirlingRes.ok) {
      const encryptedBuffer = Buffer.from(await stirlingRes.arrayBuffer());
      return new NextResponse(encryptedBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'X-SSA-PDF-Encrypted': 'true',
        },
      });
    }
    console.warn(`Stirling-PDF returned HTTP ${stirlingRes.status}, serving unencrypted fallback.`);
  } catch (err) {
    console.warn('Stirling-PDF unreachable, serving unencrypted fallback:', err instanceof Error ? err.message : err);
  }

  return new NextResponse(new Uint8Array(rawPdf), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'X-SSA-PDF-Encrypted': 'false',
    },
  });
}
