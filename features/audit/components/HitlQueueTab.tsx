'use client';

import React from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import type { AiTaskRow } from '../types';

interface HitlQueueTabProps {
  aiTasks: AiTaskRow[];
  canDecide: boolean;
  busyId: string | null;
  onDecision: (taskId: string, decision: 'APPROVED' | 'REJECTED') => void;
}

export function HitlQueueTab({
  aiTasks,
  canDecide,
  busyId,
  onDecision,
}: HitlQueueTabProps) {
  if (aiTasks.length === 0) {
    return (
      <Card className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
        No AI agent callback tasks received yet. Trigger an audit or send a signed callback to{' '}
        <code className="font-mono">/api/callbacks/n8n</code>.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {aiTasks.map((task) => (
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
              <p className="text-sm font-semibold text-[var(--ssa-ink)] mt-2">{task.summary}</p>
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
                    onClick={() => onDecision(task.id, 'APPROVED')}
                    className="min-h-[44px]"
                  >
                    <CheckCircle2 size={14} aria-hidden="true" /> Approve
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={busyId !== null}
                    onClick={() => onDecision(task.id, 'REJECTED')}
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
      ))}
    </div>
  );
}
