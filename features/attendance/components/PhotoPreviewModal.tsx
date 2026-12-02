'use client';

import React from 'react';
import Image from 'next/image';
import { Modal } from '@/components/ui';
import type { RosterRow } from '../types';

interface PhotoPreviewModalProps {
  row: RosterRow | null;
  onClose: () => void;
}

export function PhotoPreviewModal({ row, onClose }: PhotoPreviewModalProps) {
  return (
    <Modal
      open={row !== null}
      onClose={onClose}
      title={row ? `Foto Absensi · ${row.fullName}` : 'Foto Absensi'}
    >
      {row?.latestLog?.photoUrl && (
        <div className="space-y-4">
          <Image
            src={row.latestLog.photoUrl}
            alt={`Foto absensi ${row.fullName}`}
            width={560}
            height={420}
            unoptimized
            className="w-full max-h-[70dvh] h-auto rounded-lg border border-[var(--ssa-border)] object-contain bg-[var(--ssa-ink)]"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono bg-[var(--ssa-surface-subtle)] p-3 rounded-lg border border-[var(--ssa-border)] tabular-nums">
            <div>
              <span className="text-[var(--ssa-ink-muted)]">NIK:</span>{' '}
              <strong className="text-[var(--ssa-ink)]">{row.nik}</strong>
            </div>
            <div>
              <span className="text-[var(--ssa-ink-muted)]">Divisi:</span>{' '}
              <strong className="text-[var(--ssa-ink)]">{row.division}</strong>
            </div>
            <div>
              <span className="text-[var(--ssa-ink-muted)]">Jarak GPS:</span>{' '}
              <strong className="text-[var(--ssa-ink)]">
                {Math.round(row.latestLog.distanceM)}m
              </strong>
            </div>
            <div>
              <span className="text-[var(--ssa-ink-muted)]">Liveness:</span>{' '}
              <strong className="text-[var(--ssa-ink)]">
                {(row.latestLog.livenessScore * 100).toFixed(0)}%
              </strong>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
