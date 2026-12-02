'use client';

import React, { useState } from 'react';
import { Badge, Button, Table, TableContainer, Td, Th, Thead } from '@/components/ui';
import type { OutboxRow } from '../types';

const OUTBOX_VARIANT: Record<OutboxRow['status'], 'warning' | 'success' | 'danger'> = {
  PENDING: 'warning',
  DISPATCHED: 'success',
  FAILED: 'danger',
};

interface WebhookOutboxTabProps {
  outboxEvents: OutboxRow[];
  canDispatch: boolean;
  busyId: string | null;
  onDispatch: (outboxId: string) => void;
}

export function WebhookOutboxTab({
  outboxEvents,
  canDispatch,
  busyId,
  onDispatch,
}: WebhookOutboxTabProps) {
  const [expandedOutboxId, setExpandedOutboxId] = useState<string | null>(null);

  return (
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
                      onClick={() => onDispatch(ev.id)}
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
  );
}
