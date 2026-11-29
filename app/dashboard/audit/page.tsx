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
  AlertCircle,
} from 'lucide-react';
import { useERP } from '@/lib/erpContext';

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

const OUTBOX_STYLE: Record<OutboxRow['status'], string> = {
  PENDING: 'bg-amber-50 text-amber-900 border-amber-300',
  DISPATCHED: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  FAILED: 'bg-red-50 text-red-900 border-red-300',
};

export default function AuditPage() {
  const { user, showToast } = useERP();
  const [activeTab, setActiveTab] = useState<'hitl' | 'outbox' | 'logs'>('hitl');
  const [automationMode, setAutomationMode] = useState<'local_simulator' | 'n8n'>('local_simulator');
  const [aiTasks, setAiTasks] = useState<AiTaskRow[]>([]);
  const [outboxEvents, setOutboxEvents] = useState<OutboxRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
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
      }
    } catch {
      setErrorMsg('Failed to load audit & webhook records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAudit();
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#525B66]">
            Event-Driven Automation & Governance
          </p>
          <h2 className="text-2xl font-bold text-[#1E242B] mt-0.5 flex items-center gap-2">
            <ShieldCheck size={22} className="text-[#C2410C]" />
            <span>Webhook Outbox & AI HITL Audit</span>
          </h2>
          <div className="mt-2">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-mono font-semibold px-2.5 py-1 rounded border ${
                automationMode === 'n8n'
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                  : 'bg-[#FFFFFF] text-[#1E242B] border-[#D6D8DC]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  automationMode === 'n8n' ? 'bg-emerald-600' : 'bg-[#C2410C]'
                }`}
              />
              {automationMode === 'n8n'
                ? 'Automation Mode: Live n8n Orchestrator'
                : 'Automation Mode: Local Simulator (n8n Webhook Contract Active)'}
            </span>
          </div>
        </div>

        {activeTab === 'outbox' && canDispatch && (
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => handleDispatch()}
            className="min-h-[44px] px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg flex items-center gap-2 cursor-pointer"
          >
            <Send size={15} />
            <span>{busyId === 'dispatch-all' ? 'Dispatching...' : 'Dispatch Pending Queue'}</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#D6D8DC] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('hitl')}
          className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 cursor-pointer ${
            activeTab === 'hitl'
              ? 'bg-[#1E242B] text-white'
              : 'bg-[#FFFFFF] border border-[#D6D8DC] text-[#1E242B]'
          }`}
        >
          <Cpu size={15} />
          <span>AI Approval Queue ({aiTasks.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('outbox')}
          className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 cursor-pointer ${
            activeTab === 'outbox'
              ? 'bg-[#1E242B] text-white'
              : 'bg-[#FFFFFF] border border-[#D6D8DC] text-[#1E242B]'
          }`}
        >
          <Webhook size={15} />
          <span>Webhook Outbox ({outboxEvents.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 cursor-pointer ${
            activeTab === 'logs'
              ? 'bg-[#1E242B] text-white'
              : 'bg-[#FFFFFF] border border-[#D6D8DC] text-[#1E242B]'
          }`}
        >
          <History size={15} />
          <span>System Audit Trail ({auditLogs.length})</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <AlertCircle size={18} className="shrink-0 text-red-700" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-8 text-center text-sm text-[#525B66]">
          Loading audit & outbox telemetry...
        </div>
      ) : activeTab === 'hitl' ? (
        <div className="space-y-4">
          {aiTasks.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-8 text-center text-sm text-[#525B66]">
              No AI agent callback tasks received yet. Trigger an audit or send a signed callback to{' '}
              <code className="font-mono">/api/callbacks/n8n</code>.
            </div>
          ) : (
            aiTasks.map((task) => (
              <div
                key={task.id}
                className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded bg-[#1E242B] text-white">
                        {task.agentName}
                      </span>
                      <span className="font-mono text-xs text-[#525B66]">{task.actionType}</span>
                      {task.project && (
                        <span className="font-mono text-xs text-[#C2410C]">{task.project.code}</span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-[#1E242B] mt-2">{task.summary}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded border border-[#D6D8DC] bg-[#F7F6F2] text-[#1E242B]">
                      {task.status}
                    </span>
                    {canDecide && task.status === 'AWAITING_REVIEW' && (
                      <>
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => handleDecision(task.id, 'APPROVED')}
                          className="min-h-[44px] px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 size={14} /> Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => handleDecision(task.id, 'REJECTED')}
                          className="min-h-[44px] px-3.5 py-2 border border-red-300 text-red-800 hover:bg-red-50 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle size={14} /> Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <pre className="bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg p-3 text-xs font-mono text-[#1E242B] overflow-x-auto">
                  {JSON.stringify(task.recommendation, null, 2)}
                </pre>
              </div>
            ))
          )}
        </div>
      ) : activeTab === 'outbox' ? (
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F7F6F2] border-b border-[#D6D8DC] text-xs font-mono uppercase text-[#525B66]">
                <tr>
                  <th className="px-4 py-3.5">Event & Idempotency Key</th>
                  <th className="px-4 py-3.5">Project</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Attempts</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D6D8DC]">
                {outboxEvents.map((ev) => (
                  <React.Fragment key={ev.id}>
                    <tr className="hover:bg-[#F7F6F2]/60">
                      <td className="px-4 py-3.5">
                        <span className="font-mono font-semibold text-[#1E242B] block">
                          {ev.eventType}
                        </span>
                        <span className="font-mono text-[11px] text-[#525B66]">
                          {ev.idempotencyKey}
                        </span>
                        {ev.lastError && (
                          <span className="block text-xs text-red-700 mt-0.5">{ev.lastError}</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#525B66]">
                        {ev.project?.code ?? '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`text-xs font-mono font-semibold px-2.5 py-0.5 rounded border ${OUTBOX_STYLE[ev.status]}`}
                        >
                          {ev.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#1E242B]">
                        {ev.attempts}
                      </td>
                      <td className="px-4 py-3.5 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedOutboxId(expandedOutboxId === ev.id ? null : ev.id)
                          }
                          className="min-h-[44px] px-3 py-1.5 rounded-lg border border-[#D6D8DC] text-xs font-medium text-[#1E242B] cursor-pointer"
                        >
                          {expandedOutboxId === ev.id ? 'Hide JSON' : 'Payload'}
                        </button>
                        {canDispatch && ev.status !== 'DISPATCHED' && (
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => handleDispatch(ev.id)}
                            className="min-h-[44px] px-3 py-1.5 rounded-lg bg-[#1E242B] hover:bg-[#C2410C] text-white text-xs font-semibold cursor-pointer"
                          >
                            {busyId === ev.id ? 'Sending...' : 'Retry'}
                          </button>
                        )}
                      </td>
                    </tr>
                    {expandedOutboxId === ev.id && (
                      <tr>
                        <td colSpan={5} className="bg-[#F7F6F2] px-4 py-3">
                          <pre className="text-xs font-mono text-[#1E242B] overflow-x-auto">
                            {JSON.stringify(ev.payload, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F7F6F2] border-b border-[#D6D8DC] text-xs font-mono uppercase text-[#525B66]">
                <tr>
                  <th className="px-4 py-3.5">Timestamp</th>
                  <th className="px-4 py-3.5">Actor</th>
                  <th className="px-4 py-3.5">Action</th>
                  <th className="px-4 py-3.5">Entity</th>
                  <th className="px-4 py-3.5">Project</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D6D8DC]">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F7F6F2]/60 font-mono text-xs">
                    <td className="px-4 py-3 text-[#525B66] tabular-nums">
                      {log.createdAt.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="px-4 py-3 font-sans font-medium text-[#1E242B]">
                      {log.actor?.fullName ?? log.actorRole ?? 'SYSTEM'}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#C2410C]">{log.action}</td>
                    <td className="px-4 py-3 text-[#1E242B]">
                      {log.entityType} {log.entityId ? `(${log.entityId.slice(0, 8)})` : ''}
                    </td>
                    <td className="px-4 py-3 text-[#525B66]">{log.project?.code ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
