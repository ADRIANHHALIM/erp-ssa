'use client';

import React from 'react';
import { FileDown } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import type { LeaveRow } from '../types';

interface EmailPreviewModalProps {
  previewLeave: LeaveRow | null;
  pdfPreviewLeave: LeaveRow | null;
  onCloseEmailPreview: () => void;
  onClosePdfPreview: () => void;
}

export function EmailPreviewModal({
  previewLeave,
  pdfPreviewLeave,
  onCloseEmailPreview,
  onClosePdfPreview,
}: EmailPreviewModalProps) {
  return (
    <>
      <Modal
        open={previewLeave !== null}
        onClose={onCloseEmailPreview}
        title={`Status Email · ${previewLeave?.documentNumber ?? previewLeave?.leaveType ?? ''}`}
      >
        {previewLeave && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-[var(--ssa-surface-subtle)] p-3 rounded-lg border border-[var(--ssa-border)] font-mono">
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Penerima:</span>{' '}
                <strong className="text-[var(--ssa-ink)] break-all">
                  {previewLeave.recipientEmail ?? previewLeave.employee.email ?? '-'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Status Email:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">{previewLeave.emailStatus}</strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)]">No. Dokumen:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">
                  {previewLeave.documentNumber ?? '-'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Verifikasi:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">
                  {previewLeave.verificationCode ?? '-'}
                </strong>
              </div>
            </div>
            <p className="text-[var(--ssa-ink-muted)]">
              Detail lengkap isi HTML email dan riwayat pengiriman tersedia di menu{' '}
              <strong className="text-[var(--ssa-ink)]">
                Webhook &amp; AI Audit → Email Dispatch Log
              </strong>
              .
            </p>
          </div>
        )}
      </Modal>

      <Modal
        open={pdfPreviewLeave !== null}
        onClose={onClosePdfPreview}
        title={`Dokumen Resmi HRD · ${
          pdfPreviewLeave?.documentNumber ?? pdfPreviewLeave?.leaveType ?? ''
        }`}
        subtitle={
          pdfPreviewLeave
            ? `${pdfPreviewLeave.employee.fullName} (${pdfPreviewLeave.employee.nik}) · ${pdfPreviewLeave.project.code}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
        footer={
          pdfPreviewLeave ? (
            <>
              <Button variant="outline" onClick={onClosePdfPreview}>
                Tutup
              </Button>
              <a
                href={`/api/hr/leaves/${pdfPreviewLeave.id}/pdf`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[44px] rounded-lg bg-[var(--ssa-amber)] text-[var(--ssa-ink)] text-sm font-semibold hover:opacity-95"
              >
                <FileDown size={15} aria-hidden="true" />
                <span>Download PDF</span>
              </a>
            </>
          ) : undefined
        }
      >
        {pdfPreviewLeave && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono bg-[var(--ssa-surface-subtle)] p-3 rounded-lg border border-[var(--ssa-border)]">
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Status:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">{pdfPreviewLeave.status}</strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Verifikasi:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">
                  {pdfPreviewLeave.verificationCode ?? '-'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Email:</span>{' '}
                <strong className="text-[var(--ssa-ink)] break-all">
                  {pdfPreviewLeave.recipientEmail ?? pdfPreviewLeave.employee.email ?? '-'}
                </strong>
              </div>
            </div>
            <iframe
              src={`/api/hr/leaves/${pdfPreviewLeave.id}/pdf?inline=1`}
              title={`Approval PDF ${pdfPreviewLeave.documentNumber ?? pdfPreviewLeave.id}`}
              className="w-full h-[62dvh] min-h-[420px] rounded-lg border border-[var(--ssa-border)] bg-white"
            />
          </div>
        )}
      </Modal>
    </>
  );
}
