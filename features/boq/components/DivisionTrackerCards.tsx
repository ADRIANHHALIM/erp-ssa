'use client';

import React from 'react';
import { Bell, CheckCircle2, FileDown, XCircle } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import { BOQ_DIVISION_MAP } from '@/lib/businessModules';
import { formatIdr, formatWibTimestamp } from '@/lib/format';
import {
  SECTION_STATUS_VARIANT,
  type BoqRecord,
  type BoqSectionRecord,
} from '../types';

interface DivisionTrackerCardsProps {
  activeBoq: BoqRecord;
  activeSectionId: string | undefined;
  isReviewer: boolean;
  busyAction: string | null;
  onSelectSection: (section: BoqSectionRecord) => void;
  onSendReminder: (sectionId: string) => void;
  onApproveSection: (sectionId: string) => void;
  onRequestRevision: (section: BoqSectionRecord) => void;
  onExportPdf: (allowDraft: boolean) => void;
}

export function DivisionTrackerCards({
  activeBoq,
  activeSectionId,
  isReviewer,
  busyAction,
  onSelectSection,
  onSendReminder,
  onApproveSection,
  onRequestRevision,
  onExportPdf,
}: DivisionTrackerCardsProps) {
  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-[var(--ssa-ink)]">
            Division Submission Tracker ({activeBoq.approvedSectionsCount}/
            {activeBoq.totalSectionsCount} Divisi Approved)
          </h3>
          <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5">
            Pilih kartu divisi untuk mengisi atau me-review tabel Material &amp; Upah. Kirim
            reminder untuk divisi yang belum submit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!activeBoq.readyForMerge && (
            <Button
              variant="outline"
              size="sm"
              disabled={busyAction !== null}
              onClick={() => onExportPdf(true)}
              className="min-h-[44px]"
            >
              <FileDown size={15} aria-hidden="true" />
              <span>
                {busyAction === 'export-draft' ? 'Merging Draft...' : 'Preview Draft Merged PDF'}
              </span>
            </Button>
          )}

          <Button
            variant="primary"
            disabled={!activeBoq.readyForMerge || busyAction !== null}
            onClick={() => onExportPdf(false)}
          >
            <FileDown size={16} aria-hidden="true" />
            <span>
              {busyAction === 'export-full'
                ? 'Merging via Stirling-PDF...'
                : 'Merge & Download Full BoQ PDF'}
            </span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-3">
        {activeBoq.sections.map((sec) => {
          const meta = BOQ_DIVISION_MAP[sec.division];
          const isSelected = sec.id === activeSectionId;
          const needsSubmission = ['NOT_STARTED', 'DRAFT', 'REVISION_REQUESTED'].includes(
            sec.status
          );

          return (
            <div
              key={sec.id}
              className={`rounded-xl border p-4 flex flex-col justify-between transition-colors ${
                isSelected
                  ? 'bg-[var(--ssa-surface)] border-2 border-[var(--ssa-orange)] shadow-[inset_0_4px_0_0_var(--ssa-amber)]'
                  : 'bg-[var(--ssa-amber-soft)]/50 border-[var(--ssa-border)] hover:border-[var(--ssa-amber)]'
              }`}
            >
              <div>
                <button
                  type="button"
                  onClick={() => onSelectSection(sec)}
                  className="w-full text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-[var(--ssa-ink)]">
                      {meta.code} · {sec.assignedRole}
                    </span>
                    <Badge variant={SECTION_STATUS_VARIANT[sec.status]}>{sec.status}</Badge>
                  </div>
                  <p className="font-bold text-sm text-[var(--ssa-ink)] mt-2">{meta.shortLabel}</p>
                  <p className="text-base font-mono font-bold text-[var(--ssa-ink)] tabular-nums mt-1">
                    {formatIdr(sec.sectionTotal)}
                  </p>
                  <p className="text-[11px] text-[var(--ssa-ink-muted)] mt-0.5 tabular-nums">
                    {sec.items.length} item · Mat {formatIdr(sec.subtotalMaterial)}
                  </p>
                </button>

                {sec.lastRemindedAt && needsSubmission && (
                  <p className="text-[11px] font-mono text-[var(--ssa-warning)] mt-1.5 tabular-nums">
                    Reminded: {formatWibTimestamp(sec.lastRemindedAt)}
                  </p>
                )}
                {sec.reviewNotes && (
                  <p className="text-[11px] text-[var(--ssa-ink-muted)] mt-1 line-clamp-2">
                    Note: {sec.reviewNotes}
                  </p>
                )}
              </div>

              {isReviewer && (
                <div className="mt-3 pt-2.5 border-t border-[var(--ssa-border)] flex flex-wrap gap-1.5">
                  {needsSubmission && (
                    <Button
                      variant="secondary"
                      size="sm"
                      fullWidth
                      disabled={busyAction !== null}
                      onClick={() => onSendReminder(sec.id)}
                    >
                      <Bell size={13} aria-hidden="true" />
                      <span>
                        {busyAction === `remind-${sec.id}` ? 'Sending...' : 'Kirim Reminder'}
                      </span>
                    </Button>
                  )}

                  {sec.status === 'SUBMITTED' && (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busyAction !== null}
                        onClick={() => onApproveSection(sec.id)}
                        className="flex-1"
                      >
                        <CheckCircle2 size={13} aria-hidden="true" /> Approve
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={busyAction !== null}
                        onClick={() => onRequestRevision(sec)}
                        className="flex-1"
                      >
                        <XCircle size={13} aria-hidden="true" /> Revisi
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
