'use client';

import React from 'react';
import { Button, Field, Modal, Textarea } from '@/components/ui';
import { BOQ_DIVISION_MAP } from '@/lib/businessModules';
import type { BoqSectionRecord } from '../types';

interface BoqRevisionModalProps {
  section: BoqSectionRecord | null;
  note: string;
  busyAction: string | null;
  onNoteChange: (val: string) => void;
  onClose: () => void;
  onSubmitRevision: (sectionId: string, note: string) => void;
}

export function BoqRevisionModal({
  section,
  note,
  busyAction,
  onNoteChange,
  onClose,
  onSubmitRevision,
}: BoqRevisionModalProps) {
  return (
    <Modal
      open={Boolean(section)}
      onClose={onClose}
      title="Minta Revisi BoQ Divisi"
      subtitle={section ? BOQ_DIVISION_MAP[section.division].label : undefined}
      maxWidthClass="max-w-md"
    >
      {section && (
        <div className="space-y-4">
          <Field
            id="revision-note-textarea"
            label={`Catatan Revisi untuk Divisi (${section.assignedRole})`}
          >
            <Textarea
              id="revision-note-textarea"
              rows={3}
              value={note}
              onChange={(e) => onNoteChange(e.target.value)}
              placeholder="Contoh: Volume bekisting K-350 perlu diverifikasi ulang dengan gambar pondasi REV-03."
            />
          </Field>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={busyAction !== null}
              onClick={() => onSubmitRevision(section.id, note)}
            >
              Kirim Permintaan Revisi
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
