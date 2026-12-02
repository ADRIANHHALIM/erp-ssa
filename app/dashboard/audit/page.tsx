'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Cpu,
  Webhook,
  History,
  CheckCircle2,
  XCircle,
  Send,
  Mail,
  Eye,
} from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  Modal,
  PageHeader,
  Table,
  TableContainer,
  Tabs,
  Td,
  Th,
  Thead,
} from '@/components/ui';

interface AiTaskRow {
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

interface OutboxRow {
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

interface AuditLogRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actorRole: string | null;
  createdAt: string;
  project: { code: string } | null;
  actor: { fullName: string } | null;
}

interface EmailDispatchRow {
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

const OUTBOX_VARIANT: Record<OutboxRow['status'], 'warning' | 'success' | 'danger'> = {
  PENDING: 'warning',
  DISPATCHED: 'success',
  FAILED: 'danger',
};

export default function AuditPage() {
  const { user, showToast } = useERP();
  const [activeTab, setActiveTab] = useState<'hitl' | 'outbox' | 'logs' | 'emails'>('hitl');
  const [automationMode, setAutomationMode] = useState<'local_simulator' | 'n8n'>('local_simulator');
  const [aiTasks, setAiTasks] = useState<AiTaskRow[]>([]);
  const [outboxEvents, setOutboxEvents] = useState<OutboxRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailDispatchRow[]>([]);
  const [previewEmail, setPreviewEmail] = useState<EmailDispatchRow | null>(null);
  const [expandedOutboxId, setExpandedOutboxId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canDecide = user
    ? [
        'HR_ADMIN',
        'DIRECTOR',
        'ESTIMATOR',
        'PROCUREMENT',
        'ENG_CIVIL',
        'ENG_MECHANICAL',
        'ENG_ELECTRICAL',
      ].includes(user.role)
    : false;
  const canDispatch = user
    ? ['HR_ADMIN', 'DIRECTOR', 'ESTIMATOR', 'PROCUREMENT'].includes(user.role)
    : false;

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/audit', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setAutomationMode(data.automationMode === 'n8n' ? 'n8n' : 'local_simulator');
        setAiTasks(data.aiTasks ?? []);
        setOutboxEvents(data.outboxEvents ?? []);
        setAuditLogs(data.auditLogs ?? []);
        setEmailLogs(data.emailLogs ?? []);
      }
    } catch {
      setErrorMsg('Failed to load audit & webhook records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAudit();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadAudit]);

  const handleDecision = async (taskId: string, decision: 'APPROVED' | 'REJECTED') => {
    setBusyId(taskId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/audit/ai-tasks/${taskId}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to record decision');
        return;
      }
      showToast(`AI task ${decision.toLowerCase()}`);
      await loadAudit();
    } finally {
      setBusyId(null);
    }
  };

  const handleDispatch = async (outboxId?: string) => {
    setBusyId(outboxId || 'dispatch-all');
    setErrorMsg(null);
    try {
      const res = await fetch('/api/webhooks/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(outboxId ? { outboxId } : {}),
      });
      if (res.ok) {
        const data = await res.json();
        const dispatched = (data.results ?? []).filter(
          (r: { status: string }) => r.status === 'DISPATCHED'
        ).length;
        showToast(`Dispatched ${dispatched} of ${(data.results ?? []).length} outbox event(s)`);
        await loadAudit();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Event-Driven Automation & Governance"
        title="Webhook Outbox & AI HITL Audit"
        icon={<ShieldCheck size={18} />}
        actions={
          activeTab === 'outbox' && canDispatch ? (
            <Button
              variant="primary"
              disabled={busyId !== null}
              loading={busyId === 'dispatch-all'}
              onClick={() => handleDispatch()}
            >
              <Send size={15} aria-hidden="true" />
              <span>{busyId === 'dispatch-all' ? 'Dispatching...' : 'Dispatch Pending Queue'}</span>
            </Button>
          ) : undefined
        }
      />

      <div>
        <Badge variant={automationMode === 'n8n' ? 'success' : 'sage'}>
          <span
            className={`w-2 h-2 rounded-full ${
              automationMode === 'n8n' ? 'bg-[#166534]' : 'bg-[var(--ssa-ink)]'
            }`}
            aria-hidden="true"
          />
          {automationMode === 'n8n'
            ? 'Automation Mode: Live n8n Orchestrator'
            : 'Automation Mode: Local Simulator (n8n Webhook Contract Active)'}
        </Badge>
      </div>

      <Tabs
        ariaLabel="Audit and automation tabs"
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          {
            id: 'hitl',
            label: `AI Approval Queue (${aiTasks.length})`,
            icon: <Cpu size={15} />,
          },
          {
            id: 'outbox',
            label: `Webhook Outbox (${outboxEvents.length})`,
            icon: <Webhook size={15} />,
          },
          {
            id: 'logs',
            label: `System Audit Trail (${auditLogs.length})`,
            icon: <History size={15} />,
          },
          {
            id: 'emails',
            label: `Email Dispatch Log (${emailLogs.length})`,
            icon: <Mail size={15} />,
          },
        ]}
      />

      {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

      {loading ? (
        <Card className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
          Loading audit &amp; outbox telemetry...
        </Card>
      ) : activeTab === 'hitl' ? (
        <div className="space-y-4">
          {aiTasks.length === 0 ? (
            <Card className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
              No AI agent callback tasks received yet. Trigger an audit or send a signed callback to{' '}
              <code className="font-mono">/api/callbacks/n8n</code>.
            </Card>
          ) : (
            aiTasks.map((task) => (
              <Card key={task.id} className="p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="olive">{task.agentName}</Badge>
                      <span className="font-mono text-xs text-[var(--ssa-ink-muted)]">
                        {task.actionType}
                      </span>
                      {task.project && <Badge variant="lemon">{task.project.code}</Badge>}
                    </div>
                    <p className="text-sm font-semibold text-[var(--ssa-ink)] mt-2">
                      {task.summary}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge
                      variant={
                        task.status === 'APPROVED'
                          ? 'success'
                          : task.status === 'REJECTED'
                          ? 'danger'
                          : 'warning'
                      }
                    >
                      {task.status}
                    </Badge>
                    {canDecide && task.status === 'AWAITING_REVIEW' && (
                      <>
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busyId !== null}
                          onClick={() => handleDecision(task.id, 'APPROVED')}
                          className="min-h-[44px]"
                        >
                          <CheckCircle2 size={14} aria-hidden="true" /> Approve
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={busyId !== null}
                          onClick={() => handleDecision(task.id, 'REJECTED')}
                          className="min-h-[44px]"
                        >
                          <XCircle size={14} aria-hidden="true" /> Reject
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                <pre className="max-w-full bg-[var(--ssa-amber-soft)] border border-[var(--ssa-border)] rounded-lg p-3 text-xs font-mono text-[var(--ssa-ink)] overflow-x-auto whitespace-pre-wrap break-all">
                  {JSON.stringify(task.recommendation, null, 2)}
                </pre>
              </Card>
            ))
          )}
        </div>
      ) : activeTab === 'outbox' ? (
        <TableContainer label="Webhook Outbox Events">
          <Table>
            <Thead>
              <tr>
                <Th>Event &amp; Idempotency Key</Th>
                <Th>Project</Th>
                <Th>Status</Th>
                <Th numeric>Attempts</Th>
                <Th numeric>Actions</Th>
              </tr>
            </Thead>
            <tbody className="divide-y divide-[var(--ssa-border)]">
              {outboxEvents.map((ev) => (
                <React.Fragment key={ev.id}>
                  <tr className="hover:bg-[var(--ssa-amber-soft)]/50">
                    <Td>
                      <span className="font-mono font-semibold text-[var(--ssa-ink)] block">
                        {ev.eventType}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--ssa-ink-muted)]">
                        {ev.idempotencyKey}
                      </span>
                      {ev.lastError && (
                        <span className="block text-xs text-[var(--ssa-danger)] mt-0.5">
                          {ev.lastError}
                        </span>
                      )}
                    </Td>
                    <Td className="font-mono text-xs text-[var(--ssa-ink-muted)]">
                      {ev.project?.code ?? '-'}
                    </Td>
                    <Td>
                      <Badge variant={OUTBOX_VARIANT[ev.status]}>{ev.status}</Badge>
                    </Td>
                    <Td numeric className="text-[var(--ssa-ink)]">
                      {ev.attempts}
                    </Td>
                    <Td numeric className="space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setExpandedOutboxId(expandedOutboxId === ev.id ? null : ev.id)
                        }
                        className="min-h-[44px]"
                      >
                        {expandedOutboxId === ev.id ? 'Hide JSON' : 'Payload'}
                      </Button>
                      {canDispatch && ev.status !== 'DISPATCHED' && (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busyId !== null}
                          onClick={() => handleDispatch(ev.id)}
                          className="min-h-[44px]"
                        >
                          {busyId === ev.id ? 'Sending...' : 'Retry'}
                        </Button>
                      )}
                    </Td>
                  </tr>
                  {expandedOutboxId === ev.id && (
                    <tr>
                      <td colSpan={5} className="bg-[var(--ssa-amber-soft)] px-4 py-3">
                        <pre className="max-w-full text-xs font-mono text-[var(--ssa-ink)] overflow-x-auto whitespace-pre-wrap break-all">
                          {JSON.stringify(ev.payload, null, 2)}
                        </pre>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </Table>
        </TableContainer>
      ) : activeTab === 'logs' ? (
        <TableContainer label="System Audit Trail">
          <Table>
            <Thead>
              <tr>
                <Th>Timestamp</Th>
                <Th>Actor</Th>
                <Th>Action</Th>
                <Th>Entity</Th>
                <Th>Project</Th>
              </tr>
            </Thead>
            <tbody className="divide-y divide-[var(--ssa-border)] font-mono text-xs">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-[var(--ssa-amber-soft)]/50">
                  <Td className="text-[var(--ssa-ink-muted)] tabular-nums">
                    {log.createdAt.slice(0, 19).replace('T', ' ')}
                  </Td>
                  <Td className="font-sans font-medium text-[var(--ssa-ink)]">
                    {log.actor?.fullName ?? log.actorRole ?? 'SYSTEM'}
                  </Td>
                  <Td className="font-semibold text-[var(--ssa-orange-text)]">{log.action}</Td>
                  <Td className="text-[var(--ssa-ink)]">
                    {log.entityType} {log.entityId ? `(${log.entityId.slice(0, 8)})` : ''}
                  </Td>
                  <Td className="text-[var(--ssa-ink-muted)]">{log.project?.code ?? '-'}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableContainer>
      ) : (
        <div className="space-y-4">
          <Alert variant="info">
            <span className="text-xs">
              Pengiriman email otomatis mendukung SMTP Live, Docker Mailpit (inbox lokal di{' '}
              <code className="font-mono font-semibold">http://localhost:8025</code>), atau mode
              log lokal saat server SMTP tidak aktif.
            </span>
          </Alert>
          <TableContainer label="Email Dispatch Log">
            <Table>
              <Thead>
                <tr>
                  <Th>Timestamp</Th>
                  <Th>To &amp; Subject</Th>
                  <Th>Attachment</Th>
                  <Th>Mode &amp; Status</Th>
                  <Th numeric>Preview</Th>
                </tr>
              </Thead>
              <tbody className="divide-y divide-[var(--ssa-border)] text-xs">
                {emailLogs.length === 0 ? (
                  <tr>
                    <Td colSpan={5} className="text-center py-8 text-[var(--ssa-ink-muted)]">
                      Belum ada email dokumen HRD atau slip gaji yang dikirim.
                    </Td>
                  </tr>
                ) : (
                  emailLogs.map((em) => (
                    <tr key={em.id} className="hover:bg-[var(--ssa-amber-soft)]/50 align-top">
                      <Td className="font-mono text-[var(--ssa-ink-muted)] tabular-nums">
                        {em.createdAt.slice(0, 19).replace('T', ' ')}
                      </Td>
                      <Td>
                        <div className="font-mono font-semibold text-[var(--ssa-ink)] break-all">
                          {em.toEmail}
                        </div>
                        <div className="text-[var(--ssa-ink-muted)] mt-0.5">{em.subject}</div>
                      </Td>
                      <Td className="font-mono text-[var(--ssa-ink)]">
                        {em.attachmentName ?? '-'}
                      </Td>
                      <Td>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge
                            variant={
                              em.deliveryMode === 'SMTP_LIVE'
                                ? 'success'
                                : em.deliveryMode === 'MAILPIT_LOCAL'
                                ? 'lemon'
                                : 'sage'
                            }
                          >
                            {em.deliveryMode}
                          </Badge>
                          <Badge variant={em.status === 'SENT' ? 'success' : 'danger'}>
                            {em.status}
                          </Badge>
                        </div>
                        {em.errorMessage && (
                          <div className="text-[11px] text-[var(--ssa-ink-muted)] mt-1">
                            {em.errorMessage}
                          </div>
                        )}
                      </Td>
                      <Td numeric>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setPreviewEmail(em)}
                          className="min-h-[44px]"
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>Preview</span>
                        </Button>
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </Table>
          </TableContainer>
        </div>
      )}

      <Modal
        open={previewEmail !== null}
        onClose={() => setPreviewEmail(null)}
        title="Preview Email Dispatch"
        subtitle={previewEmail ? `${previewEmail.toEmail} · ${previewEmail.deliveryMode}` : undefined}
        maxWidthClass="max-w-2xl"
      >
        {previewEmail && (
          <div className="space-y-3 text-xs">
            <div className="font-mono bg-[var(--ssa-surface-subtle)] p-3 rounded-lg border border-[var(--ssa-border)] space-y-1">
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Subject:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">{previewEmail.subject}</strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Attachment:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">
                  {previewEmail.attachmentName ?? 'None'}
                </strong>
              </div>
            </div>
            <div
              className="p-3 rounded-lg border border-[var(--ssa-border)] bg-white overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: previewEmail.htmlBody }}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
