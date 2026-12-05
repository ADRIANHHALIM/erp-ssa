'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { CalendarDays, ClipboardCheck, MapPin, RefreshCw, Users } from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { formatWibTime } from '@/lib/worldTime';
import {
  Alert,
  Button,
  EpcAttendanceRosterIcon,
  EpcSiteGateIcon,
  PageHeader,
  StatCard,
  Tabs,
} from '@/components/ui';
import type { MonitorResponse, RosterRow } from './types';
import {
  DivisionProgressStrip,
  type CanonicalDivisionBucket,
} from './components/DivisionProgressStrip';
import { AttendanceFilterBar } from './components/AttendanceFilterBar';
import { AttendanceRosterTable } from './components/AttendanceRosterTable';
import { PhotoPreviewModal } from './components/PhotoPreviewModal';
import { MonthlyRecapTab } from './components/MonthlyRecapTab';
import { AttendanceLocationsTab } from './components/AttendanceLocationsTab';
import { AttendanceCorrectionsTab } from './components/AttendanceCorrectionsTab';

type MonitorTab = 'TODAY' | 'RECAP' | 'LOCATIONS' | 'CORRECTIONS';

export function AttendanceMonitorPage() {
  const { user, activeProjectId, wibDate } = useERP();
  const [activeTab, setActiveTab] = useState<MonitorTab>('TODAY');
  const [date, setDate] = useState<string>(wibDate);
  const [lastLiveSyncAt, setLastLiveSyncAt] = useState<string | null>(null);
  const [liveSyncTick, setLiveSyncTick] = useState<number>(0);
  const [division, setDivision] = useState<string>('ALL');
  const [chartDivisionFilter, setChartDivisionFilter] = useState<CanonicalDivisionBucket | null>(null);
  const [status, setStatus] = useState<string>('ALL');
  const [projectId, setProjectId] = useState<string>('ALL');
  const [data, setData] = useState<MonitorResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewRow, setPreviewRow] = useState<RosterRow | null>(null);

  const isHrAdmin = user?.role === 'HR_ADMIN';

  const loadMonitor = useCallback(
    async (silent = false) => {
      if (!isHrAdmin) {
        setLoading(false);
        return;
      }
      if (!silent) {
        setLoading(true);
      }
      setErrorMsg(null);
    try {
      const params = new URLSearchParams({ date, division, status, projectId });
      const res = await fetch(`/api/attendance/monitor?${params.toString()}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setErrorMsg(body.error ?? 'Gagal memuat data monitoring absensi.');
        return;
      }
      const json: MonitorResponse = await res.json();
      setData(json);
      setLastLiveSyncAt(formatWibTime(new Date(), true));
    } catch {
      setErrorMsg('Koneksi ke server monitoring terputus.');
    } finally {
      setLoading(false);
    }
  }, [isHrAdmin, date, division, status, projectId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadMonitor();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadMonitor]);

  useEffect(() => {
    if (!isHrAdmin) return;
    const es = new EventSource('/api/attendance/stream');
    es.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as { type?: string };
        if (
          parsed.type === 'CLOCK_IN' ||
          parsed.type === 'CLOCK_OUT' ||
          parsed.type === 'CORRECTION_APPROVED'
        ) {
          setLiveSyncTick((t) => t + 1);
          void loadMonitor(true);
        }
      } catch {
        // Ignore malformed event
      }
    };
    const fallbackInterval = setInterval(() => {
      if (activeTab === 'TODAY') {
        void loadMonitor(true);
      }
    }, 10_000);
    return () => {
      es.close();
      clearInterval(fallbackInterval);
    };
  }, [isHrAdmin, activeTab, loadMonitor]);

  if (user && !isHrAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader
          kicker="Restricted HR Module · 403"
          title="Attendance Monitor"
          icon={<EpcAttendanceRosterIcon size={18} />}
        />
        <Alert variant="danger">
          <strong className="block font-semibold">
            Akses Terbatas: Khusus HR &amp; Central Admin
          </strong>
          <p className="mt-1">
            Halaman monitoring absensi lintas divisi hanya dapat diakses oleh HR Admin. Untuk
            melakukan check-in atau melihat riwayat pribadi Anda, silakan buka menu Absence.
          </p>
          <div className="mt-4">
            <Link href="/dashboard/absence">
              <Button variant="primary">
                <EpcSiteGateIcon size={15} />
                <span>Buka Menu Absence Saya</span>
              </Button>
            </Link>
          </div>
        </Alert>
      </div>
    );
  }

  const summary = data?.summary;
  const byDivision = data?.byDivision ?? [];
  const roster = data?.roster ?? [];
  const projects = data?.projects ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        kicker={`HR Command · Cross-Division Telemetry (${summary?.date ?? date})`}
        title="Attendance Monitor & Payroll Recap"
        icon={<EpcAttendanceRosterIcon size={18} />}
        actions={
          <>
            {lastLiveSyncAt && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F0FDF4] border border-[#86EFAC] text-[#166534] text-xs font-mono font-semibold">
                <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse" aria-hidden="true" />
                Live Real-Time · {lastLiveSyncAt}
              </span>
            )}
            <Link href="/dashboard/absence">
              <Button variant="outline">
                <EpcSiteGateIcon size={15} />
                <span>Absence Check-In</span>
              </Button>
            </Link>
            <Button variant="outline" onClick={() => void loadMonitor(false)}>
              <RefreshCw size={14} aria-hidden="true" />
              <span>Refresh</span>
            </Button>
          </>
        }
      />

      <Tabs<MonitorTab>
        ariaLabel="Attendance HR Command Center tabs"
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'TODAY', label: 'Monitoring Hari Ini', icon: <Users size={15} /> },
          { id: 'RECAP', label: 'Rekap Bulanan & Payroll', icon: <CalendarDays size={15} /> },
          { id: 'LOCATIONS', label: 'Lokasi Absensi', icon: <MapPin size={15} /> },
          { id: 'CORRECTIONS', label: 'Koreksi & Lembur', icon: <ClipboardCheck size={15} /> },
        ]}
      />

      {activeTab === 'TODAY' && (
        <>
          {errorMsg && (
            <Alert variant="danger">
              <strong className="block font-semibold">Gagal Memuat Monitor</strong>
              <span>{errorMsg}</span>
            </Alert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            <StatCard
              title="Total Karyawan"
              value={summary ? String(summary.totalEmployees) : '-'}
              caption="Terdaftar di roster aktif"
            />
            <StatCard
              title="Sudah Absen"
              value={summary ? String(summary.presentCount) : '-'}
              caption={
                summary ? `${summary.attendanceRatePct}% kehadiran hari ini` : 'Menghitung...'
              }
            />
            <StatCard
              title="Belum Absen"
              value={summary ? String(summary.notYetCount) : '-'}
              caption="Menunggu clock-in"
              highlighted={Boolean(summary && summary.notYetCount > 0)}
            />
            <StatCard
              title="HSE Warning"
              value={summary ? String(summary.hseWarningCount) : '-'}
              caption="Sertifikat K3 expired / dekat"
            />
          </div>

          <DivisionProgressStrip
            byDivision={byDivision}
            selectedDivision={division}
            selectedChartGroup={chartDivisionFilter?.canonicalKey ?? null}
            onSelectDivision={(div) => {
              setChartDivisionFilter(null);
              setDivision(div);
            }}
            onSelectChartGroup={(bucket) => {
              setChartDivisionFilter(bucket);
              if (!bucket) {
                setDivision('ALL');
              } else if (bucket.rawDivisions.length === 1) {
                setDivision(bucket.rawDivisions[0]);
              } else {
                setDivision('ALL');
              }
            }}
          />

          <AttendanceFilterBar
            date={date}
            division={division}
            status={status}
            projectId={projectId}
            activeProjectId={activeProjectId}
            byDivision={byDivision}
            projects={projects}
            onDateChange={setDate}
            onDivisionChange={(div) => {
              setChartDivisionFilter(null);
              setDivision(div);
            }}
            onStatusChange={setStatus}
            onProjectChange={setProjectId}
          />

          <AttendanceRosterTable
            roster={
              chartDivisionFilter && chartDivisionFilter.rawDivisions.length > 1
                ? roster.filter((r) => chartDivisionFilter.rawDivisions.includes(r.division))
                : roster
            }
            loading={loading}
            dateLabel={summary?.date ?? date}
            isHolidayOrWeekend={Boolean(
              data?.serverTime?.isHoliday || data?.serverTime?.isWeekend
            )}
            holidayName={data?.serverTime?.holidayName ?? null}
            onPreviewPhoto={setPreviewRow}
          />

          <PhotoPreviewModal row={previewRow} onClose={() => setPreviewRow(null)} />
        </>
      )}

      {activeTab === 'RECAP' && (
        <MonthlyRecapTab
          divisions={byDivision.map((d) => d.division)}
          liveSyncTick={liveSyncTick}
        />
      )}

      {activeTab === 'LOCATIONS' && <AttendanceLocationsTab projects={projects} />}

      {activeTab === 'CORRECTIONS' && <AttendanceCorrectionsTab />}
    </div>
  );
}
