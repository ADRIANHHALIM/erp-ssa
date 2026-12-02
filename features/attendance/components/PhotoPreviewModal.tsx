'use client';

import React, { useState } from 'react';
import { Camera, ExternalLink } from 'lucide-react';
import { Modal } from '@/components/ui';
import type { RosterRow } from '../types';

interface PhotoPreviewModalProps {
  row: RosterRow | null;
  onClose: () => void;
}

export function PhotoPreviewModal({ row, onClose }: PhotoPreviewModalProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const photoUrl = row?.latestLog?.photoUrl ?? null;
  const loadFailed = Boolean(photoUrl && failedSrc === photoUrl);

  return (
    <Modal
      open={row !== null}
      onClose={onClose}
      title={row ? `Foto Absensi · ${row.fullName}` : 'Foto Absensi'}
    >
      {row?.latestLog && photoUrl && (
        <div className="space-y-4">
          {loadFailed ? (
            <div className="w-full h-60 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-subtle)] flex flex-col items-center justify-center gap-2 text-xs text-[var(--ssa-ink-muted)]">
              <Camera size={24} aria-hidden="true" />
              <span>Foto tidak tersedia di penyimpanan.</span>
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoUrl}
              alt={`Foto absensi ${row.fullName}`}
              loading="eager"
              decoding="async"
              onError={() => setFailedSrc(photoUrl)}
              className="w-full max-h-[65dvh] h-auto rounded-lg border border-[var(--ssa-border)] object-contain bg-[var(--ssa-ink)]"
            />
          )}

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
              <span className="text-[var(--ssa-ink-muted)]">Liveness Score:</span>{' '}
              <strong className="text-[var(--ssa-ink)]">
                {(row.latestLog.livenessScore * 100).toFixed(0)}%
              </strong>
            </div>
            <div className="sm:col-span-2 truncate">
              <span className="text-[var(--ssa-ink-muted)]">Storage URL:</span>{' '}
              <strong className="text-[var(--ssa-ink)]">{photoUrl}</strong>
            </div>
          </div>

          <div className="flex justify-end">
            <a
              href={photoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface)] hover:border-[var(--ssa-amber)] text-xs font-semibold text-[var(--ssa-ink)] inline-flex items-center gap-1.5"
            >
              <span>Buka di Tab Baru</span>
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      )}
    </Modal>
  );
}
