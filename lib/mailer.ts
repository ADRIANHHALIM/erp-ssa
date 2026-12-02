import nodemailer from 'nodemailer';
import prisma from '@/lib/prisma';

export type EmailRelatedType = 'HR_DOCUMENT' | 'PAYSLIP' | 'BOQ_PACKAGE';
export type EmailDeliveryMode = 'SMTP_LIVE' | 'MAILPIT_LOCAL' | 'SIMULATED_LOCAL';

export interface EmailAttachmentInput {
  filename: string;
  content: Buffer;
  contentType?: string;
}

export interface SendPortalEmailInput {
  projectId?: string | null;
  relatedType: EmailRelatedType;
  relatedId: string;
  toEmail: string;
  ccEmail?: string | null;
  subject: string;
  htmlBody: string;
  textBody?: string;
  attachments?: EmailAttachmentInput[];
  sentById?: string | null;
}

export interface SendPortalEmailResult {
  ok: boolean;
  deliveryMode: EmailDeliveryMode;
  status: 'SENT' | 'FAILED';
  actualRecipient: string;
  messageId: string | null;
  logId: string;
  errorMessage?: string;
}

export async function sendPortalEmail(
  input: SendPortalEmailInput
): Promise<SendPortalEmailResult> {
  const overrideTo = process.env.SMTP_OVERRIDE_TO?.trim() || '';
  const actualRecipient = overrideTo || input.toEmail;
  const isRedirected = Boolean(overrideTo && overrideTo !== input.toEmail);

  const subject = isRedirected
    ? `${input.subject} [Redirected from ${input.toEmail}]`
    : input.subject;

  const htmlBody = isRedirected
    ? `<p style="font-family:monospace;font-size:12px;color:#B83509;">[Demo Redirect: Original recipient ${input.toEmail}]</p>${input.htmlBody}`
    : input.htmlBody;

  const smtpHost = process.env.SMTP_HOST?.trim() || '';
  const smtpPort = Number(process.env.SMTP_PORT || '1025');
  const smtpSecure = process.env.SMTP_SECURE === 'true';
  const smtpUser = process.env.SMTP_USER?.trim() || '';
  const smtpPass = process.env.SMTP_PASS?.trim() || '';
  const smtpFrom = process.env.SMTP_FROM?.trim() || 'PT SSA HRD System <hrd@ptssa.co.id>';

  const attachmentName = input.attachments?.[0]?.filename ?? null;

  let deliveryMode: EmailDeliveryMode = 'SIMULATED_LOCAL';
  let status: 'SENT' | 'FAILED' = 'SENT';
  let messageId: string | null = null;
  let errorMessage: string | undefined;

  if (smtpHost) {
    const isMailpit = smtpHost.toLowerCase().includes('mailpit') || smtpPort === 1025;
    deliveryMode = isMailpit ? 'MAILPIT_LOCAL' : 'SMTP_LIVE';

    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        connectionTimeout: 6000,
        greetingTimeout: 6000,
        socketTimeout: 10000,
        ...(smtpUser && smtpPass
          ? { auth: { user: smtpUser, pass: smtpPass } }
          : {}),
      });

      const info = await transporter.sendMail({
        from: smtpFrom,
        to: actualRecipient,
        ...(input.ccEmail ? { cc: input.ccEmail } : {}),
        subject,
        html: htmlBody,
        ...(input.textBody ? { text: input.textBody } : {}),
        ...(input.attachments?.length
          ? {
              attachments: input.attachments.map((att) => ({
                filename: att.filename,
                content: att.content,
                contentType: att.contentType ?? 'application/pdf',
              })),
            }
          : {}),
      });

      messageId = info.messageId || `smtp-${Date.now()}`;
      status = 'SENT';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SMTP transport unavailable';
      // In non-Docker local dev, fall back cleanly to SIMULATED_LOCAL if local Mailpit/SMTP isn't reachable
      if (isMailpit) {
        deliveryMode = 'SIMULATED_LOCAL';
        status = 'SENT';
        messageId = `local-sim-${Date.now()}`;
        errorMessage = `Mailpit unreachable (${msg}); logged locally.`;
      } else {
        status = 'FAILED';
        errorMessage = msg;
      }
    }
  } else {
    deliveryMode = 'SIMULATED_LOCAL';
    status = 'SENT';
    messageId = `local-sim-${Date.now()}`;
  }

  const log = await prisma.emailDispatchLog.create({
    data: {
      projectId: input.projectId ?? null,
      relatedType: input.relatedType,
      relatedId: input.relatedId,
      toEmail: actualRecipient,
      ccEmail: input.ccEmail ?? null,
      subject,
      htmlBody,
      attachmentName,
      deliveryMode,
      status,
      messageId,
      errorMessage: errorMessage ?? null,
      sentById: input.sentById ?? null,
    },
  });

  return {
    ok: status === 'SENT',
    deliveryMode,
    status,
    actualRecipient,
    messageId,
    logId: log.id,
    errorMessage,
  };
}
