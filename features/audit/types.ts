export interface AiTaskRow {
  id: string;
  agentName: string;
  actionType: string;
  summary: string;
  recommendation: Record<string, unknown>;
  status: 'AWAITING_REVIEW' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  project: { code: string; name: string } | null;
  reviewedBy: { fullName: string; role: string } | null;
}

export interface OutboxRow {
  id: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  idempotencyKey: string;
  status: 'PENDING' | 'DISPATCHED' | 'FAILED';
  attempts: number;
  lastError: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
  project: { code: string } | null;
}

export interface AuditLogRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actorRole: string | null;
  createdAt: string;
  project: { code: string } | null;
  actor: { fullName: string } | null;
}

export interface EmailDispatchRow {
  id: string;
  relatedType: string;
  relatedId: string;
  toEmail: string;
  subject: string;
  htmlBody: string;
  attachmentName: string | null;
  deliveryMode: 'SMTP_LIVE' | 'MAILPIT_LOCAL' | 'SIMULATED_LOCAL';
  status: 'SENT' | 'FAILED';
  messageId: string | null;
  errorMessage: string | null;
  createdAt: string;
  sentBy: { fullName: string; role: string } | null;
}
