'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ShieldAlert,
  CheckCircle2,
  RefreshCw,
  Clock,
  ExternalLink,
} from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  EpcAttendanceRosterIcon,
  EpcSiteGateIcon,
  PageHeader,
  Select,
} from '@/components/ui';

interface EmployeeOption {
  id: string;
  nik: string;
  fullName: string;
  email: string | null;
  hseStatus: string;
}

interface AttendanceLogRow {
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

export default function AbsencePage() {
  const { user, activeProjectId, activeProject, showToast } = useERP();
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [logs, setLogs] = useState<AttendanceLogRow[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [iframeReady, setIframeReady] = useState(false);
  const [iframeHeight, setIframeHeight] = useState<number>(740);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const latestTokenRef = useRef<{ token: string; context: unknown } | null>(null);

  const isHrAdmin = user?.role === 'HR_ADMIN';

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    setLogsError(null);
    try {
      const params = new URLSearchParams({ scope: 'self' });
      if (activeProjectId) {
        params.set('projectId', activeProjectId);
      }
      const res = await fetch(`/api/attendance/logs?${params.toString()}`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        setLogsError(errBody.error ?? 'Gagal memuat riwayat absensi pribadi.');
        return;
      }
      const data = await res.json();
      setLogs(data.logs ?? []);
    } catch {
      setLogsError('Koneksi terputus saat memuat riwayat absensi.');
    } finally {
      setLoadingLogs(false);
    }
  }, [activeProjectId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLogs();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadLogs]);

  useEffect(() => {
    if (!isHrAdmin) return;
    fetch('/api/hr/employees', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.employees) {
          setEmployees(data.employees);
          const ownProfile = data.employees.find(
            (e: EmployeeOption) =>
              (user?.email && e.email === user.email) || e.nik === 'SSA-2021-001'
          );
          if (ownProfile) {
            setSelectedEmployeeId(ownProfile.id);
          }
        }
      })
      .catch(() => {});
  }, [isHrAdmin, user?.email]);

  const mintAndSendContext = useCallback(
    async (msgType: 'SSA_CONTEXT_INIT' | 'SSA_PROJECT_CHANGED') => {
      if (!activeProjectId) return;
      setEmbedError(null);
      try {
        const res = await fetch('/api/attendance/embed-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            projectId: activeProjectId,
            ...(isHrAdmin && selectedEmployeeId ? { employeeId: selectedEmployeeId } : {}),
          }),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          setEmbedError(errBody.error ?? 'Gagal menyiapkan token absensi.');
          return;
        }
        const data = await res.json();
        latestTokenRef.current = data;

        if (iframeRef.current?.contentWindow) {
          iframeRef.current.contentWindow.postMessage(
            { type: msgType, token: data.token, context: data.context },
            window.location.origin
          );
        }
      } catch {
        setEmbedError('Tidak dapat menghubungi layanan token absensi.');
      }
    },
    [activeProjectId, selectedEmployeeId, isHrAdmin]
  );

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'SSA_ATTENDANCE_READY') {
        setIframeReady(true);
        void mintAndSendContext('SSA_CONTEXT_INIT');
      } else if (msg.type === 'SSA_ATTENDANCE_SUBMITTED') {
        showToast('Absensi berhasil direkam');
        void loadLogs();
      } else if (msg.type === 'SSA_IFRAME_HEIGHT' && typeof msg.height === 'number') {
        const clamped = Math.min(1200, Math.max(560, Math.ceil(msg.height)));
        setIframeHeight(clamped);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [mintAndSendContext, loadLogs, showToast]);

  useEffect(() => {
    if (!iframeReady) return;
    const timer = setTimeout(() => {
      void mintAndSendContext('SSA_PROJECT_CHANGED');
    }, 0);
    return () => clearTimeout(timer);
  }, [activeProjectId, selectedEmployeeId, iframeReady, mintAndSendContext]);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker={`Personal Check-In & GPS Geofence · ${activeProject?.code ?? 'Select Project'}`}
        title="Absence Check-In & HSE Gate"
        icon={<EpcSiteGateIcon size={18} />}
        actions={
          <>
            {isHrAdmin && employees.length > 0 && (
              <Select
                value={selectedEmployeeId}
                onChange={(e) => setSelectedEmployeeId(e.target.value)}
                aria-label="Mode Demo Penguji (Pilih Karyawan)"
                className="w-auto"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    Demo Penguji: {emp.fullName} ({emp.hseStatus})
                  </option>
                ))}
              </Select>
            )}

            {isHrAdmin && (
              <Link href="/dashboard/attendance">
                <Button variant="outline">
                  <EpcAttendanceRosterIcon size={15} />
                  <span>HR Monitor</span>
                </Button>
              </Link>
            )}

            <Button variant="outline" onClick={loadLogs}>
              <RefreshCw size={14} aria-hidden="true" />
              <span>Refresh</span>
            </Button>
          </>
        }
      />

      {(embedError || logsError) && (
        <Alert variant="danger">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <strong className="block font-semibold">Kendala Layanan Absensi</strong>
              <span className="text-xs">{embedError ?? logsError}</span>
            </div>
            <Button
              variant="outline"
              onClick={() => {
                void mintAndSendContext('SSA_CONTEXT_INIT');
                void loadLogs();
              }}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Coba Muat Ulang</span>
            </Button>
          </div>
        </Alert>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-6 items-start">
        <Card className="xl:col-span-6 overflow-hidden">
          <div className="px-4 py-3 bg-[var(--ssa-sage-soft)] border-b border-[var(--ssa-border)] flex items-center justify-between gap-2">
            <span className="text-xs font-mono font-semibold text-[var(--ssa-ink)] truncate">
              GPS &amp; Liveness Terminal (/attendance/)
            </span>
            <a
              href="/attendance/"
              target="_blank"
              rel="noreferrer"
              className="text-xs font-mono font-semibold text-[var(--ssa-olive-deep)] inline-flex items-center gap-1 hover:underline shrink-0 min-h-[32px]"
            >
              <span>Open Tab</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>
          <iframe
            ref={iframeRef}
            src="/attendance/"
            title="PT SSA Personal Absence Check-In"
            allow="camera; geolocation"
            style={{ height: `${iframeHeight}px` }}
            className="w-full border-0 bg-[var(--ssa-cream)] transition-[height] duration-150"
          />
        </Card>

        <Card className="xl:col-span-6 overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--ssa-border)] flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[var(--ssa-ink)]">
                Riwayat Absence Pribadi
              </h3>
              <p className="text-xs text-[var(--ssa-ink-muted)]">
                Catatan check-in &amp; check-out pribadi Anda pada proyek {activeProject?.code ?? 'aktif'}.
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
              Belum ada catatan absensi Anda untuk proyek {activeProject?.code ?? 'ini'}. Lakukan check-in di panel sebelah kiri.
            </div>
          ) : (
            <div className="divide-y divide-[var(--ssa-border)]">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="p-4 flex items-start gap-4 hover:bg-[var(--ssa-sage-soft)]/40"
                >
                  {log.photoUrl ? (
                    <Image
                      src={log.photoUrl}
                      alt={`${log.employee.fullName} check-in`}
                      width={96}
                      height={72}
                      unoptimized
                      className="w-24 h-18 object-cover rounded-lg border border-[var(--ssa-border)] shrink-0 bg-[var(--ssa-olive-deep)]"
                    />
                  ) : (
                    <div className="w-24 h-18 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-sage-soft)] shrink-0" />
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
      </div>
    </div>
  );
}
