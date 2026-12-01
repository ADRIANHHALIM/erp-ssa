import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import {
  buildHrDocumentEmailHtml,
  buildHrDocumentPdf,
  formatHrDocumentNumber,
  HrDocumentType,
} from '@/lib/hrDocumentPdf';
import { sendPortalEmail } from '@/lib/mailer';

const resendSchema = z.object({
  toEmail: z.string().trim().email('Format email tujuan tidak valid.').optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(['HR_ADMIN', 'DIRECTOR']);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  let body: unknown = {};
  try {
    const raw = await request.text();
    if (raw.trim().length > 0) body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = resendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid email address' }, { status: 400 });
  }

  const leave = await prisma.leaveRequest.findUnique({
    where: { id },
    include: {
      employee: {
        include: { user: { select: { email: true } } },
      },
      project: true,
      reviewedBy: { select: { fullName: true, role: true } },
    },
  });

  if (!leave) {
    return NextResponse.json({ error: 'HR document not found' }, { status: 404 });
  }

  if (leave.status === 'PENDING') {
    return NextResponse.json(
      { error: 'Dokumen masih PENDING. Setujui atau tolak terlebih dahulu.' },
      { status: 409 }
    );
  }

  const targetEmail =
    parsed.data.toEmail ??
    leave.recipientEmail ??
    leave.employee.user?.email ??
    leave.employee.email ??
    `${leave.employee.nik.toLowerCase()}@ptssa.co.id`;

  const documentNumber =
    leave.documentNumber ??
    formatHrDocumentNumber(
      leave.leaveType as HrDocumentType,
      leave.id,
      leave.reviewedAt ?? leave.createdAt
    );

  const emailCopy = buildHrDocumentEmailHtml({
    documentNumber,
    leaveType: leave.leaveType as HrDocumentType,
    status: leave.status,
    employeeName: leave.employee.fullName,
    employeeNik: leave.employee.nik,
    projectCode: leave.project.code,
    projectName: leave.project.name,
    startDate: leave.startDate.toISOString(),
    endDate: leave.endDate.toISOString(),
    reviewNotes: leave.reviewNotes,
    verificationCode: leave.verificationCode,
  });

  const attachments =
    leave.status === 'APPROVED'
      ? [
          {
            filename: `${documentNumber.replace(/\//g, '-')}.pdf`,
            content: buildHrDocumentPdf({
              id: leave.id,
              documentNumber,
              leaveType: leave.leaveType as HrDocumentType,
              status: 'APPROVED',
              employeeName: leave.employee.fullName,
              employeeNik: leave.employee.nik,
              division: leave.employee.division,
              jobTitle: leave.employee.jobTitle,
              projectCode: leave.project.code,
              projectName: leave.project.name,
              siteAddress: leave.project.siteAddress,
              startDate: leave.startDate.toISOString(),
              endDate: leave.endDate.toISOString(),
              reason: leave.reason,
              aiRecommendation: leave.aiRecommendation,
              reviewNotes: leave.reviewNotes,
              approverName: leave.reviewedBy?.fullName ?? auth.session.fullName,
              approverRole: leave.reviewedBy?.role ?? auth.session.role,
              reviewedAt: (leave.reviewedAt ?? new Date()).toISOString(),
              verificationCode: leave.verificationCode,
            }),
            contentType: 'application/pdf',
          },
        ]
      : [];

  const emailResult = await sendPortalEmail({
    projectId: leave.projectId,
    relatedType: 'HR_DOCUMENT',
    relatedId: leave.id,
    toEmail: targetEmail,
    subject: emailCopy.subject,
    htmlBody: emailCopy.htmlBody,
    textBody: emailCopy.textBody,
    attachments,
    sentById: auth.session.sub,
  });

  const emailStatus =
    emailResult.status === 'FAILED'
      ? 'FAILED'
      : emailResult.deliveryMode === 'SMTP_LIVE'
      ? 'SENT_SMTP'
      : emailResult.deliveryMode === 'MAILPIT_LOCAL'
      ? 'SENT_MAILPIT'
      : 'SIMULATED_LOCAL';

  const updated = await prisma.leaveRequest.update({
    where: { id: leave.id },
    data: {
      recipientEmail: targetEmail,
      emailStatus,
      emailSentAt: emailResult.ok ? new Date() : null,
    },
    include: {
      employee: {
        select: {
          id: true,
          nik: true,
          fullName: true,
          division: true,
          jobTitle: true,
          email: true,
        },
      },
      project: { select: { id: true, code: true, name: true } },
      submittedBy: { select: { fullName: true } },
      reviewedBy: { select: { fullName: true } },
    },
  });

  return NextResponse.json({ leave: updated, emailResult });
}
