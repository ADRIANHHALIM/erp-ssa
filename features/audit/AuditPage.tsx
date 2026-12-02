'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Cpu, History, Mail, Send, ShieldCheck, Webhook } from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { Alert, Badge, Button, Card, PageHeader, Tabs } from '@/components/ui';
import type { AiTaskRow, AuditLogRow, EmailDispatchRow, OutboxRow } from './types';
import { HitlQueueTab } from './components/HitlQueueTab';
import { WebhookOutboxTab } from './components/WebhookOutboxTab';
import { EmailDispatchTab } from './components/EmailDispatchTab';
import { SystemAuditTrailTab } from './components/SystemAuditTrailTab';

export function AuditPage() {
  const { user, showToast } = useERP();
  const [activeTab, setActiveTab] = useState<'hitl' | 'outbox' | 'logs' | 'emails'>('hitl');
  const [automationMode, setAutomationMode] = useState<'local_simulator' | 'n8n'>(
    'local_simulator'
  );
  const [aiTasks, setAiTasks] = useState<AiTaskRow[]>([]);
  const [outboxEvents, setOutboxEvents] = useState<OutboxRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailDispatchRow[]>([]);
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
              automationMode === 'n8n' ? 'bg-[#166534]' : 'bg-[var(--ssa-orange)]'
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
          { id: 'hitl', label: `AI Approval Queue (${aiTasks.length})`, icon: <Cpu size={15} /> },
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
        <HitlQueueTab
          aiTasks={aiTasks}
          canDecide={canDecide}
          busyId={busyId}
          onDecision={handleDecision}
        />
      ) : activeTab === 'outbox' ? (
        <WebhookOutboxTab
          outboxEvents={outboxEvents}
          canDispatch={canDispatch}
          busyId={busyId}
          onDispatch={handleDispatch}
        />
      ) : activeTab === 'logs' ? (
        <SystemAuditTrailTab auditLogs={auditLogs} />
      ) : (
        <EmailDispatchTab emailLogs={emailLogs} />
      )}
    </div>
  );
}
