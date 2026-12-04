'use client';

import React, { useState } from 'react';
import { Eye } from 'lucide-react';
import { Alert, Badge, Button, Modal, Table, TableContainer, Td, Th, Thead } from '@/components/ui';
import { formatWibTimestampWithSeconds } from '@/lib/format';
import type { EmailDispatchRow } from '../types';

interface EmailDispatchTabProps {
  emailLogs: EmailDispatchRow[];
}

export function EmailDispatchTab({ emailLogs }: EmailDispatchTabProps) {
  const [previewEmail, setPreviewEmail] = useState<EmailDispatchRow | null>(null);

  return (
    <div className="space-y-4">
      <Alert variant="info">
        <span className="text-xs">
          Pengiriman email otomatis mendukung SMTP Live, Docker Mailpit (inbox lokal di{' '}
          <code className="font-mono font-semibold">http://localhost:8025</code>), atau mode log
          lokal saat server SMTP tidak aktif.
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
                    {formatWibTimestampWithSeconds(em.createdAt)}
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

      <Modal
        open={previewEmail !== null}
        onClose={() => setPreviewEmail(null)}
        title="Preview Email Dispatch"
        subtitle={
          previewEmail ? `${previewEmail.toEmail} · ${previewEmail.deliveryMode}` : undefined
        }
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
