'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Camera, CheckCircle2, Clock, ExternalLink, ShieldAlert } from 'lucide-react';
import { formatIdr, formatWibTimestampWithSeconds } from '@/lib/format';
import { getRollingPeriods } from '@/lib/worldTime';
import { Badge, Card, Modal, Select } from '@/components/ui';

export interface AbsenceLogRow {
  id: string;
  type: 'CLOCK_IN' | 'CLOCK_OUT';
  distanceM: number;
  withinGeofence: boolean;
  livenessScore: number;
  shiftStatus?: string;
  lateMinutes?: number;
  overtimeMinutes?: number;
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

export interface PersonalRecapSummary {
  presentDays: number;
  lateDays: number;
  overtimeHours: number;
  absentDays: number;
  estimatedSiteAllowance: number;
  estimatedOvertimePay: number;
  estimatedDeduction: number;
}

const HISTORY_PERIODS = [...getRollingPeriods(13)].reverse();

function AbsenceThumbnail({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="w-24 h-18 flex items-center justify-center bg-[var(--ssa-amber-soft)] text-[var(--ssa-ink-muted)]">
        <Camera size={18} aria-hidden="true" />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="w-24 h-18 object-cover bg-[var(--ssa-ink)]"
    />
  );
}

interface PersonalAbsenceHistoryProps {
  logs: AbsenceLogRow[];
  loadingLogs: boolean;
  activeProjectCode?: string;
  selectedPeriod: string;
  onPeriodChange: (period: string) => void;
  personalRecap?: PersonalRecapSummary | null;
}

export function PersonalAbsenceHistory({
  logs,
  loadingLogs,
  activeProjectCode,
  selectedPeriod,
  onPeriodChange,
  personalRecap,
}: PersonalAbsenceHistoryProps) {
  const [previewLog, setPreviewLog] = useState<AbsenceLogRow | null>(null);
  const [failedModalSrc, setFailedModalSrc] = useState<string | null>(null);

  return (
    <>
      <Card className="xl:col-span-6 overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--ssa-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[var(--ssa-ink)]">
              Riwayat Absence Pribadi (1 Tahun)
            </h3>
            <p className="text-xs text-[var(--ssa-ink-muted)]">
              Catatan check-in &amp; check-out pribadi pada proyek {activeProjectCode ?? 'aktif'}.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Select
              aria-label="Pilih Bulan Riwayat"
              value={selectedPeriod}
              onChange={(e) => onPeriodChange(e.target.value)}
              className="min-w-[140px] w-auto font-mono text-xs"
            >
              {HISTORY_PERIODS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
            <Badge variant="sage">{logs.length} logs</Badge>
          </div>
        </div>

        {personalRecap && (
          <div className="px-5 py-3 bg-[var(--ssa-surface-subtle)] border-b border-[var(--ssa-border)] space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
              <div>
                <span className="text-[var(--ssa-ink-muted)] block">Hadir ({selectedPeriod})</span>
                <strong className="text-[var(--ssa-ink)]">{personalRecap.presentDays} hari</strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)] block">Terlambat</span>
                <strong className="text-[var(--ssa-ink)]">{personalRecap.lateDays} hari</strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)] block">Lembur</span>
                <strong className="text-[var(--ssa-ink)]">
                  {personalRecap.overtimeHours.toFixed(1)} jam
                </strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)] block">Alpha</span>
                <strong className="text-[var(--ssa-ink)]">{personalRecap.absentDays} hari</strong>
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--ssa-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono tabular-nums">
              <div className="flex flex-wrap gap-3">
                <span className="text-[#166534] font-semibold">
                  Tunj. Site: +{formatIdr(personalRecap.estimatedSiteAllowance)}
                </span>
                <span className="text-[#166534] font-semibold">
                  Lembur: +{formatIdr(personalRecap.estimatedOvertimePay)}
                </span>
                {personalRecap.estimatedDeduction > 0 && (
                  <span className="text-[#991B1B] font-semibold">
                    Potongan: -{formatIdr(personalRecap.estimatedDeduction)}
                  </span>
                )}
              </div>
              <Link
                href="/dashboard/finance"
                className="inline-flex items-center gap-1 font-sans font-semibold text-[var(--ssa-orange-text)] hover:underline shrink-0"
              >
                <span>Lihat Detail Keuangan &amp; Slip</span>
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}

        {loadingLogs ? (
          <div className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
            Memuat riwayat absensi pribadi...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
            Belum ada catatan absensi Anda untuk periode {selectedPeriod}.
          </div>
        ) : (
          <div className="divide-y divide-[var(--ssa-border)] max-h-[620px] overflow-y-auto">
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
                    <AbsenceThumbnail
                      src={log.photoUrl}
                      alt={`${log.employee.fullName} check-in`}
                    />
                  </button>
                ) : (
                  <div className="w-24 h-18 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-amber-soft)] shrink-0 flex items-center justify-center text-[var(--ssa-ink-muted)]">
                    <Camera size={18} aria-hidden="true" />
                  </div>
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
                      {formatWibTimestampWithSeconds(log.serverTimestamp)}
                    </span>
                    <span>Dist: {Math.round(log.distanceM)}m</span>
                    <span>Liveness: {(log.livenessScore * 100).toFixed(0)}%</span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-2">
                    <Badge variant="success">
                      <CheckCircle2 size={11} aria-hidden="true" /> GEOFENCE VERIFIED
                    </Badge>
                    {log.shiftStatus && (
                      <Badge
                        variant={
                          log.shiftStatus === 'LATE' || log.shiftStatus === 'EARLY_OUT'
                            ? 'warning'
                            : log.shiftStatus === 'OVERTIME'
                            ? 'lemon'
                            : 'sage'
                        }
                      >
                        {log.shiftStatus === 'LATE'
                          ? `Telat (+${log.lateMinutes ?? 0} m)`
                          : log.shiftStatus === 'OVERTIME'
                          ? `Lembur (+${((log.overtimeMinutes ?? 0) / 60).toFixed(1)} j)`
                          : log.shiftStatus}
                      </Badge>
                    )}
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
          <div className="space-y-4">
            {failedModalSrc === previewLog.photoUrl ? (
              <div className="w-full h-60 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-subtle)] flex flex-col items-center justify-center gap-2 text-xs text-[var(--ssa-ink-muted)]">
                <Camera size={24} aria-hidden="true" />
                <span>Foto tidak tersedia di penyimpanan.</span>
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewLog.photoUrl}
                alt={`Foto absensi ${previewLog.employee.fullName}`}
                loading="eager"
                decoding="async"
                onError={() => setFailedModalSrc(previewLog.photoUrl)}
                className="w-full max-h-[65dvh] h-auto rounded-lg border border-[var(--ssa-border)] object-contain bg-[var(--ssa-ink)]"
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono bg-[var(--ssa-surface-subtle)] p-3 rounded-lg border border-[var(--ssa-border)] tabular-nums">
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Jarak GPS:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">
                  {Math.round(previewLog.distanceM)}m
                </strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Liveness Score:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">
                  {(previewLog.livenessScore * 100).toFixed(0)}%
                </strong>
              </div>
              <div className="sm:col-span-2 truncate">
                <span className="text-[var(--ssa-ink-muted)]">Storage URL:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">{previewLog.photoUrl}</strong>
              </div>
            </div>

            <div className="flex justify-end">
              <a
                href={previewLog.photoUrl}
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
    </>
  );
}
