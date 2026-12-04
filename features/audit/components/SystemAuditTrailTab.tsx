'use client';

import React from 'react';
import { Table, TableContainer, Td, Th, Thead } from '@/components/ui';
import { formatWibTimestampWithSeconds } from '@/lib/format';
import type { AuditLogRow } from '../types';

interface SystemAuditTrailTabProps {
  auditLogs: AuditLogRow[];
}

export function SystemAuditTrailTab({ auditLogs }: SystemAuditTrailTabProps) {
  return (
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
                {formatWibTimestampWithSeconds(log.createdAt)}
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
  );
}
