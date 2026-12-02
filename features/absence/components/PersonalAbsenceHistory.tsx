'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import { Badge, Card, Modal } from '@/components/ui';

export interface AbsenceLogRow {
  id: string;
  type: 'CLOCK_IN' | 'CLOCK_OUT';
  distanceM: number;
  withinGeofence: boolean;
  livenessScore: number;
  hseWarning: boolean;
  photoUrl: string | null;
  serverTimestamp: string;
  employee: {
    id: string;
    nik: string;
    fullName: string;
    jobTitle: string;
    hseCertName: string | null;
  };
  project: {
    id: string;
    code: string;
    name: string;
  };
}

interface PersonalAbsenceHistoryProps {
  logs: AbsenceLogRow[];
  loadingLogs: boolean;
  activeProjectCode?: string;
}

export function PersonalAbsenceHistory({
  logs,
  loadingLogs,
  activeProjectCode,
}: PersonalAbsenceHistoryProps) {
  const [previewLog, setPreviewLog] = useState<AbsenceLogRow | null>(null);

  return (
    <>
      <Card className="xl:col-span-6 overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--ssa-border)] flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[var(--ssa-ink)]">
              Riwayat Absence Pribadi
            </h3>
            <p className="text-xs text-[var(--ssa-ink-muted)]">
              Catatan check-in &amp; check-out pribadi Anda pada proyek {activeProjectCode ?? 'aktif'}.
            </p>
          </div>
          <Badge variant="sage">{logs.length} records</Badge>
        </div>

        {loadingLogs ? (
          <div className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
            Memuat riwayat absensi pribadi...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
            Belum ada catatan absensi Anda untuk proyek {activeProjectCode ?? 'ini'}. Lakukan check-in di panel sebelah kiri.
          </div>
        ) : (
          <div className="divide-y divide-[var(--ssa-border)]">
            {logs.map((log) => (
              <div
                key={log.id}
                className="p-4 flex items-start gap-4 hover:bg-[var(--ssa-amber-soft)]/40"
              >
                {log.photoUrl ? (
                  <button
                    type="button"
                    onClick={() => setPreviewLog(log)}
                    aria-label={`Lihat foto ${log.employee.fullName}`}
                    className="shrink-0 rounded-lg overflow-hidden border border-[var(--ssa-border)] hover:border-[var(--ssa-orange)] cursor-pointer"
                  >
                    <Image
                      src={log.photoUrl}
                      alt={`${log.employee.fullName} check-in`}
                      width={96}
                      height={72}
                      unoptimized
                      className="w-24 h-18 object-cover bg-[var(--ssa-ink)]"
                    />
                  </button>
                ) : (
                  <div className="w-24 h-18 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-amber-soft)] shrink-0" />
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <span className="font-semibold text-sm text-[var(--ssa-ink)]">
                        {log.employee.fullName}
                      </span>
                      <span className="ml-2 text-xs font-mono text-[var(--ssa-ink-muted)]">
                        {log.employee.nik}
                      </span>
                    </div>
                    <Badge variant={log.type === 'CLOCK_IN' ? 'success' : 'neutral'}>
                      {log.type}
                    </Badge>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs font-mono text-[var(--ssa-ink-muted)] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} aria-hidden="true" />
                      {log.serverTimestamp.slice(0, 19).replace('T', ' ')}
                    </span>
                    <span>Dist: {Math.round(log.distanceM)}m</span>
                    <span>Liveness: {(log.livenessScore * 100).toFixed(0)}%</span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-2">
                    <Badge variant="success">
                      <CheckCircle2 size={11} aria-hidden="true" /> GEOFENCE VERIFIED
                    </Badge>
                    {log.hseWarning && (
                      <Badge variant="danger">
                        <ShieldAlert size={11} aria-hidden="true" /> HSE_EXPIRED (
                        {log.employee.hseCertName})
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={previewLog !== null}
        onClose={() => setPreviewLog(null)}
        title={previewLog ? `Foto Absensi · ${previewLog.employee.fullName}` : 'Foto Absensi'}
      >
        {previewLog?.photoUrl && (
          <Image
            src={previewLog.photoUrl}
            alt={`Foto absensi ${previewLog.employee.fullName}`}
            width={560}
            height={420}
            unoptimized
            className="w-full max-h-[70dvh] h-auto rounded-lg border border-[var(--ssa-border)] object-contain bg-[var(--ssa-ink)]"
          />
        )}
      </Modal>
    </>
  );
}
