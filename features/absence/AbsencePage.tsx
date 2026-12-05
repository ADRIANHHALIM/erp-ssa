'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { FileEdit, RefreshCw } from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import {
  Alert,
  Button,
  EpcAttendanceRosterIcon,
  EpcSiteGateIcon,
  PageHeader,
  Select,
} from '@/components/ui';
import { AttendanceIframeHost } from './components/AttendanceIframeHost';
import {
  AbsenceLogRow,
  PersonalAbsenceHistory,
  PersonalRecapSummary,
} from './components/PersonalAbsenceHistory';
import { CorrectionRequestModal } from './components/CorrectionRequestModal';

interface EmployeeOption {
  id: string;
  nik: string;
  fullName: string;
  email: string | null;
  hseStatus: string;
}

export function AbsencePage() {
  const { user, activeProjectId, activeProject, showToast, wibPeriod } = useERP();
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [logs, setLogs] = useState<AbsenceLogRow[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<string>(wibPeriod);
  const [personalRecap, setPersonalRecap] = useState<PersonalRecapSummary | null>(null);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [iframeReady, setIframeReady] = useState(false);
  const [iframeHeight, setIframeHeight] = useState<number>(840);
  const [correctionOpen, setCorrectionOpen] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const isHrAdmin = user?.role === 'HR_ADMIN';

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    setLogsError(null);
    try {
      const params = new URLSearchParams({ scope: 'self', period: selectedPeriod });
      if (activeProjectId) {
        params.set('projectId', activeProjectId);
      }
      const [logsRes, recapRes] = await Promise.all([
        fetch(`/api/attendance/logs?${params.toString()}`, {
          credentials: 'include',
          cache: 'no-store',
        }),
        fetch(`/api/attendance/recap?scope=self&period=${encodeURIComponent(selectedPeriod)}`, {
          credentials: 'include',
          cache: 'no-store',
        }),
      ]);
      if (!logsRes.ok) {
        const errBody = await logsRes.json().catch(() => ({}));
        setLogsError(errBody.error ?? 'Gagal memuat riwayat absensi pribadi.');
        return;
      }
      const data = await logsRes.json();
      setLogs(data.logs ?? []);

      if (recapRes.ok) {
        const recapData = await recapRes.json();
        const firstRow = recapData.rows?.[0];
        if (firstRow) {
          setPersonalRecap({
            presentDays: firstRow.presentDays,
            lateDays: firstRow.lateDays,
            overtimeHours: firstRow.overtimeHours,
            absentDays: firstRow.absentDays,
            estimatedSiteAllowance: firstRow.estimatedSiteAllowance ?? 0,
            estimatedOvertimePay: firstRow.estimatedOvertimePay ?? 0,
            estimatedDeduction: firstRow.estimatedDeduction ?? 0,
          });
        }
      }
    } catch {
      setLogsError('Koneksi terputus saat memuat riwayat absensi.');
    } finally {
      setLoadingLogs(false);
    }
  }, [activeProjectId, selectedPeriod]);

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
        void mintAndSendContext('SSA_PROJECT_CHANGED');
      } else if (msg.type === 'SSA_IFRAME_HEIGHT' && typeof msg.height === 'number') {
        const clamped = Math.min(1300, Math.max(640, Math.ceil(msg.height)));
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

            <Button variant="secondary" onClick={() => setCorrectionOpen(true)}>
              <FileEdit size={15} aria-hidden="true" />
              <span>Ajukan Koreksi / Klaim Lembur</span>
            </Button>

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
        <AttendanceIframeHost iframeRef={iframeRef} iframeHeight={iframeHeight} />
        <PersonalAbsenceHistory
          logs={logs}
          loadingLogs={loadingLogs}
          activeProjectCode={activeProject?.code}
          selectedPeriod={selectedPeriod}
          onPeriodChange={setSelectedPeriod}
          personalRecap={personalRecap}
        />
      </div>

      <CorrectionRequestModal
        open={correctionOpen}
        onClose={() => setCorrectionOpen(false)}
        activeProjectId={activeProjectId ?? undefined}
        onSubmitted={() => showToast('Pengajuan koreksi dikirim ke HR Admin')}
      />
    </div>
  );
}
