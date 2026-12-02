'use client';

import React from 'react';
import { Button, Field, Modal, Textarea } from '@/components/ui';
import type { PurchaseRequestRow } from '../types';

interface DoaApprovalModalProps {
  decisionModal: { pr: PurchaseRequestRow; decision: 'APPROVE' | 'REJECT' } | null;
  notes: string;
  busy: boolean;
  onClose: () => void;
  onNotesChange: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function DoaApprovalModal({
  decisionModal,
  notes,
  busy,
  onClose,
  onNotesChange,
  onSubmit,
}: DoaApprovalModalProps) {
  return (
    <Modal
      open={Boolean(decisionModal)}
      onClose={onClose}
      title={
        decisionModal?.decision === 'APPROVE' ? 'Confirm PO DOA Approval' : 'Reject Nominated PO'
      }
      subtitle={
        decisionModal ? `${decisionModal.pr.prNumber} · ${decisionModal.pr.approvalTier}` : undefined
      }
      maxWidthClass="max-w-md"
    >
      {decisionModal && (
        <form onSubmit={onSubmit} className="space-y-4">
          <Field id="doa-notes" label="Approval / Rejection Notes">
            <Textarea
              id="doa-notes"
              rows={3}
              value={notes}
              onChange={(e) => onNotesChange(e.target.value)}
              placeholder={
                decisionModal.decision === 'APPROVE'
                  ? 'Harga dalam pagu BoQ, terbitkan PO ke vendor.'
                  : 'Alasan penolakan / minta negosiasi harga ulang.'
              }
              required={decisionModal.decision === 'REJECT'}
            />
          </Field>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={decisionModal.decision === 'APPROVE' ? 'primary' : 'danger'}
              disabled={busy}
            >
              {decisionModal.decision === 'APPROVE' ? 'Approve & Issue PO' : 'Confirm Reject PO'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
