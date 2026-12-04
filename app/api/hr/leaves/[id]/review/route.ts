import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createHash, randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { formatWibDate } from '@/lib/worldTime';
import {
  buildHrDocumentEmailHtml,
  buildHrDocumentPdf,
  formatHrDocumentNumber,
  HrDocumentType,
} from '@/lib/hrDocumentPdf';
import { sendPortalEmail } from '@/lib/mailer';
import { dispatchOutboxById, enqueueOutboxEvent } from '@/lib/webhook';

const reviewSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']).optional(),
  status: z.enum(['APPROVED', 'REJECTED']).optional(),
  reviewNotes: z.string().max(500).optional(),
  recipientEmail: z
    .string()
    .trim()
    .email('Format email tujuan tidak valid.')
    .optional()
    .or(z.literal('')),
  sendEmail: z.boolean().optional(),
});

function mapDeliveryToEmailStatus(
  deliveryMode: 'SMTP_LIVE' | 'MAILPIT_LOCAL' | 'SIMULATED_LOCAL',
  status: 'SENT' | 'FAILED'
): string {
  if (status === 'FAILED') return 'FAILED';
  if (deliveryMode === 'SMTP_LIVE') return 'SENT_SMTP';
  if (deliveryMode === 'MAILPIT_LOCAL') return 'SENT_MAILPIT';
  return 'SIMULATED_LOCAL';
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(['HR_ADMIN', 'DIRECTOR']);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = reviewSchema.safeParse(body);
  const decision = parsed.success ? parsed.data.decision ?? parsed.data.status : undefined;
  if (!parsed.success || !decision) {
    return NextResponse.json({ error: 'Invalid review decision' }, { status: 400 });
  }

  const leave = await prisma.leaveRequest.findUnique({
    where: { id },
    include: {
      employee: {
        include: {
          user: { select: { id: true, email: true, role: true } },
        },
      },
      project: true,
    },
  });

  if (!leave) {
    return NextResponse.json({ error: 'Leave / document request not found' }, { status: 404 });
  }

  const reviewedAt = new Date();
  const documentNumber =
    leave.documentNumber ??
    formatHrDocumentNumber(leave.leaveType as HrDocumentType, leave.id, reviewedAt);

  const secret = process.env.JWT_SECRET || 'pt-ssa-local-verification-salt';
  const verificationCode =
    decision === 'APPROVED'
      ? `SSA-VER-${createHash('sha256')
          .update(`${secret}:${leave.id}:${documentNumber}:${reviewedAt.toISOString()}`)
          .digest('hex')
          .slice(0, 12)
          .toUpperCase()}`
      : null;

  const resolvedRecipient =
    (parsed.data.recipientEmail && parsed.data.recipientEmail.length > 0
      ? parsed.data.recipientEmail
      : null) ??
    leave.recipientEmail ??
    leave.employee.user?.email ??
    leave.employee.email ??
    `${leave.employee.nik.toLowerCase()}@ptssa.co.id`;

  const reviewNotes = parsed.data.reviewNotes?.trim() || null;

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.leaveRequest.update({
      where: { id: leave.id },
      data: {
        status: decision,
        documentNumber,
        recipientEmail: resolvedRecipient,
        reviewedById: auth.session.sub,
        reviewedAt,
        reviewNotes,
        verificationCode,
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

    if (leave.employee.user) {
      await tx.notification.create({
        data: {
          projectId: leave.projectId,
          targetRole: leave.employee.user.role,
          targetUserId: leave.employee.user.id,
          senderId: auth.session.sub,
          type: 'HR_DOCUMENT_DECISION',
          title: `Dokumen ${documentNumber} ${decision}`,
          message: `Pengajuan ${leave.leaveType} Anda (${formatWibDate(leave.startDate)}) berstatus ${decision}. Klik untuk melihat PDF resmi.`,
          actionUrl: `/dashboard/employees?tab=leaves&docId=${leave.id}`,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        projectId: leave.projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: decision === 'APPROVED' ? 'HR_DOCUMENT_APPROVED' : 'LEAVE_REVIEWED',
        entityType: 'LeaveRequest',
        entityId: leave.id,
        metadata: {
          decision,
          documentNumber,
          verificationCode,
          recipientEmail: resolvedRecipient,
        },
      },
    });

    return res;
  });

  let emailResult = null;
  const shouldSendEmail = parsed.data.sendEmail !== false;

  if (shouldSendEmail) {
    const emailCopy = buildHrDocumentEmailHtml({
      documentNumber,
      leaveType: leave.leaveType as HrDocumentType,
      status: decision,
      employeeName: leave.employee.fullName,
      employeeNik: leave.employee.nik,
      projectCode: leave.project.code,
      projectName: leave.project.name,
      startDate: leave.startDate.toISOString(),
      endDate: leave.endDate.toISOString(),
      reviewNotes,
      verificationCode,
    });

    const attachments =
      decision === 'APPROVED'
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
                reviewNotes,
                approverName: auth.session.fullName,
                approverRole: auth.session.role,
                reviewedAt: reviewedAt.toISOString(),
                verificationCode,
              }),
              contentType: 'application/pdf',
            },
          ]
        : [];

    emailResult = await sendPortalEmail({
      projectId: leave.projectId,
      relatedType: 'HR_DOCUMENT',
      relatedId: leave.id,
      toEmail: resolvedRecipient,
      subject: emailCopy.subject,
      htmlBody: emailCopy.htmlBody,
      textBody: emailCopy.textBody,
      attachments,
      sentById: auth.session.sub,
    });

    const emailStatus = mapDeliveryToEmailStatus(emailResult.deliveryMode, emailResult.status);
    const finalLeave = await prisma.leaveRequest.update({
      where: { id: leave.id },
      data: {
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

    if (decision === 'APPROVED') {
      const outbox = await prisma.$transaction((tx) =>
        enqueueOutboxEvent(tx, {
          eventType: 'hr.document_approved_email',
          projectId: leave.projectId,
          aggregateType: 'LeaveRequest',
          aggregateId: leave.id,
          idempotencyKey: `hr-doc-email-${leave.id}-${randomUUID()}`,
          payload: {
            leaveRequestId: leave.id,
            documentNumber,
            employeeName: leave.employee.fullName,
            recipientEmail: emailResult!.actualRecipient,
            deliveryMode: emailResult!.deliveryMode,
          },
        })
      );
      dispatchOutboxById(outbox.id).catch(() => {});
    }

    return NextResponse.json({ leave: finalLeave, emailResult });
  }

  return NextResponse.json({ leave: updated, emailResult });
}
