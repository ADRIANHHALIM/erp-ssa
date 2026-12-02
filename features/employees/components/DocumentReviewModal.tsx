'use client';

import React from 'react';
import { Button, Field, Input, Modal, Textarea } from '@/components/ui';
import type { LeaveRow } from '../types';

interface DocumentReviewModalProps {
  reviewTarget: { leave: LeaveRow; decision: 'APPROVED' | 'REJECTED' } | null;
  reviewEmail: string;
  reviewNotes: string;
  busy: boolean;
  onClose: () => void;
  onEmailChange: (val: string) => void;
  onNotesChange: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function DocumentReviewModal({
  reviewTarget,
  reviewEmail,
  reviewNotes,
  busy,
  onClose,
  onEmailChange,
  onNotesChange,
  onSubmit,
}: DocumentReviewModalProps) {
  return (
    <Modal
      open={reviewTarget !== null}
      onClose={onClose}
      title={
        reviewTarget?.decision === 'APPROVED'
          ? 'Approve Dokumen & Kirim Email PDF'
          : 'Tolak Pengajuan Dokumen'
      }
      subtitle={
        reviewTarget
          ? `${reviewTarget.leave.employee.fullName} · ${reviewTarget.leave.leaveType}`
          : undefined
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Field id="rev-email" label="Email Tujuan Pengiriman">
          <Input
            id="rev-email"
            type="email"
            value={reviewEmail}
            onChange={(e) => onEmailChange(e.target.value)}
            placeholder="nama@ptssa.co.id"
            required
          />
        </Field>
        <Field id="rev-notes" label="Catatan Approver (Opsional)">
          <Textarea
            id="rev-notes"
            rows={3}
            value={reviewNotes}
            onChange={(e) => onNotesChange(e.target.value)}
            placeholder="Tambahkan catatan persetujuan atau alasan penolakan..."
          />
        </Field>
        <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            variant={reviewTarget?.decision === 'REJECTED' ? 'danger' : 'primary'}
            loading={busy}
          >
            {reviewTarget?.decision === 'APPROVED' ? 'Approve & Kirim Email' : 'Konfirmasi Tolak'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
