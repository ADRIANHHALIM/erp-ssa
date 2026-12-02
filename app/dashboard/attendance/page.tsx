'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { RefreshCw, ShieldAlert, CheckCircle2, Clock, Camera } from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  EpcAttendanceRosterIcon,
  EpcSiteGateIcon,
  Input,
  Modal,
  PageHeader,
  Select,
  StatCard,
  Table,
  TableContainer,
  Td,
  Th,
  Thead,
} from '@/components/ui';

interface DivisionSummary {
  division: string;
  total: number;
  present: number;
  notYet: number;
  hseWarning: number;
}

interface RosterRow {
  employeeId: string;
  nik: string;
  fullName: string;
  division: string;
  jobTitle: string;
  assignedProject: { id: string; code: string; name: string } | null;
  hseCertName: string | null;
  hseCertExpiry: string | null;
  hseStatus: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED';
  hasHseWarning: boolean;
  attendanceStatus: 'PRESENT' | 'NOT_YET';
  hasCheckedIn: boolean;
  hasCheckedOut: boolean;
  checkInAt: string | null;
  checkOutAt: string | null;
  latestLog: {
    id: string;
    type: 'CLOCK_IN' | 'CLOCK_OUT';
    serverTimestamp: string;
    distanceM: number;
    withinGeofence: boolean;
    livenessScore: number;
    hseWarning: boolean;
    photoUrl: string | null;
    project: { id: string; code: string; name: string };
  } | null;
}

interface MonitorResponse {
  summary: {
    date: string;
    totalEmployees: number;
    presentCount: number;
    notYetCount: number;
    hseWarningCount: number;
    attendanceRatePct: number;
  };
  byDivision: DivisionSummary[];
  roster: RosterRow[];
  projects: { id: string; code: string; name: string }[];
}

function getJakartaDateInputDefault(): string {
  const jakartaNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return jakartaNow.toISOString().slice(0, 10);
}

function formatWibTime(isoString: string | null): string {
  if (!isoString) return '-';
  const date = new Date(isoString);
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export default function AttendanceMonitorPage() {
  const { user, activeProjectId } = useERP();
  const [date, setDate] = useState<string>(getJakartaDateInputDefault);
  const [division, setDivision] = useState<string>('ALL');
  const [status, setStatus] = useState<string>('ALL');
  const [projectId, setProjectId] = useState<string>('ALL');
  const [data, setData] = useState<MonitorResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewRow, setPreviewRow] = useState<RosterRow | null>(null);

  const isHrAdmin = user?.role === 'HR_ADMIN';

  const loadMonitor = useCallback(async () => {
    if (!isHrAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({ date, division, status, projectId });
      const res = await fetch(`/api/attendance/monitor?${params.toString()}`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setErrorMsg(body.error ?? 'Gagal memuat data monitoring absensi.');
        return;
      }
      const json: MonitorResponse = await res.json();
      setData(json);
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
            Halaman monitoring absensi lintas divisi hanya dapat diakses oleh HR Admin. Untuk melakukan check-in atau melihat riwayat pribadi Anda, silakan buka menu Absence.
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
        title="Attendance Monitor"
        icon={<EpcAttendanceRosterIcon size={18} />}
        actions={
          <>
            <Link href="/dashboard/absence">
              <Button variant="outline">
                <EpcSiteGateIcon size={15} />
                <span>Absence Check-In</span>
              </Button>
            </Link>
            <Button variant="outline" onClick={loadMonitor}>
              <RefreshCw size={14} aria-hidden="true" />
              <span>Refresh</span>
            </Button>
          </>
        }
      />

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
          caption={summary ? `${summary.attendanceRatePct}% kehadiran hari ini` : 'Menghitung...'}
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

      {byDivision.length > 0 && (
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--ssa-ink-muted)]">
              Rekap Per Divisi (Klik untuk Filter)
            </span>
            {division !== 'ALL' && (
              <button
                type="button"
                onClick={() => setDivision('ALL')}
                className="text-xs font-semibold text-[var(--ssa-orange-text)] hover:underline min-h-[32px] px-2"
              >
                Reset Filter Divisi
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {byDivision.map((item) => {
              const isSelected = division === item.division;
              return (
                <button
                  key={item.division}
                  type="button"
                  onClick={() => setDivision(isSelected ? 'ALL' : item.division)}
                  className={[
                    'text-left rounded-[var(--radius-md)] border px-3.5 py-2.5 min-h-[56px] transition-colors',
                    isSelected
                      ? 'bg-[var(--ssa-amber)] border-[var(--ssa-orange)] text-[var(--ssa-ink)]'
                      : 'bg-[var(--ssa-surface-subtle)] border-[var(--ssa-border)] text-[var(--ssa-ink)] hover:bg-[var(--ssa-amber-soft)]/50',
                  ].join(' ')}
                >
                  <div className="text-xs font-semibold truncate">{item.division}</div>
                  <div className="mt-1 flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--ssa-ink-muted)]">
                    <span>
                      Hadir: <strong className="text-[var(--ssa-ink)]">{item.present}/{item.total}</strong>
                    </span>
                    {item.hseWarning > 0 && (
                      <span className="text-[var(--ssa-danger)] font-bold">
                        HSE {item.hseWarning}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label
              htmlFor="monitor-date"
              className="block text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--ssa-ink-muted)] mb-1"
            >
              Tanggal (WIB)
            </label>
            <Input
              id="monitor-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div>
            <label
              htmlFor="monitor-division"
              className="block text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--ssa-ink-muted)] mb-1"
            >
              Divisi
            </label>
            <Select
              id="monitor-division"
              value={division}
              onChange={(e) => setDivision(e.target.value)}
            >
              <option value="ALL">Semua Divisi</option>
              {byDivision.map((d) => (
                <option key={d.division} value={d.division}>
                  {d.division} ({d.present}/{d.total})
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label
              htmlFor="monitor-status"
              className="block text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--ssa-ink-muted)] mb-1"
            >
              Status Kehadiran
            </label>
            <Select
              id="monitor-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="ALL">Semua Status</option>
              <option value="PRESENT">Sudah Absen</option>
              <option value="NOT_YET">Belum Absen</option>
              <option value="HSE_WARNING">HSE Warning / Expired</option>
            </Select>
          </div>

          <div>
            <label
              htmlFor="monitor-project"
              className="block text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--ssa-ink-muted)] mb-1"
            >
              Proyek Penugasan
            </label>
            <Select
              id="monitor-project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              <option value="ALL">Semua Proyek</option>
              {projects.map((proj) => (
                <option key={proj.id} value={proj.id}>
                  {proj.code}
                  {activeProjectId === proj.id ? ' (Aktif)' : ''}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      <TableContainer label="Roster Kehadiran Lintas Divisi">
        <div className="px-5 py-3.5 border-b border-[var(--ssa-border)] flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--ssa-ink)]">
              Roster Kehadiran Lintas Divisi
            </h3>
            <p className="text-xs text-[var(--ssa-ink-muted)]">
              Menampilkan {roster.length} karyawan untuk tanggal {summary?.date ?? date}
            </p>
          </div>
          <Badge variant="sage">{roster.length} karyawan</Badge>
        </div>
        <Table>
          <Thead>
            <tr>
              <Th>Karyawan &amp; NIK</Th>
              <Th>Divisi &amp; Jabatan</Th>
              <Th>Proyek</Th>
              <Th>Status</Th>
              <Th>Jam (WIB)</Th>
              <Th>Geofence &amp; Liveness</Th>
              <Th>HSE Gate</Th>
              <Th className="text-right">Foto</Th>
            </tr>
          </Thead>
          <tbody>
            {loading ? (
              <tr>
                <Td colSpan={8} className="text-center py-8 text-[var(--ssa-ink-muted)]">
                  Memuat roster absensi...
                </Td>
              </tr>
            ) : roster.length === 0 ? (
              <tr>
                <Td colSpan={8} className="text-center py-8 text-[var(--ssa-ink-muted)]">
                  Tidak ada data karyawan yang sesuai dengan filter saat ini.
                </Td>
              </tr>
            ) : (
              roster.map((row) => (
                <tr key={row.employeeId} className="hover:bg-[var(--ssa-amber-soft)]/30">
                  <Td>
                    <div className="font-semibold text-[var(--ssa-ink)]">{row.fullName}</div>
                    <div className="text-xs font-mono text-[var(--ssa-ink-muted)]">{row.nik}</div>
                  </Td>
                  <Td>
                    <div className="text-sm font-medium text-[var(--ssa-ink)]">{row.division}</div>
                    <div className="text-xs text-[var(--ssa-ink-muted)]">{row.jobTitle}</div>
                  </Td>
                  <Td>
                    <span className="text-xs font-mono text-[var(--ssa-ink)]">
                      {row.latestLog?.project.code ?? row.assignedProject?.code ?? '-'}
                    </span>
                  </Td>
                  <Td>
                    {row.hasCheckedIn ? (
                      <Badge variant="success">
                        <CheckCircle2 size={11} aria-hidden="true" /> Sudah Absen
                      </Badge>
                    ) : (
                      <Badge variant="warning">
                        <Clock size={11} aria-hidden="true" /> Belum Absen
                      </Badge>
                    )}
                  </Td>
                  <Td className="font-mono text-xs tabular-nums">
                    <div>In: {formatWibTime(row.checkInAt)}</div>
                    <div className="text-[var(--ssa-ink-muted)]">
                      Out: {formatWibTime(row.checkOutAt)}
                    </div>
                  </Td>
                  <Td className="font-mono text-xs tabular-nums">
                    {row.latestLog ? (
                      <div>
                        <div>
                          {Math.round(row.latestLog.distanceM)}m ·{' '}
                          {row.latestLog.withinGeofence ? 'Inside' : 'Outside'}
                        </div>
                        <div className="text-[var(--ssa-ink-muted)]">
                          Liveness {(row.latestLog.livenessScore * 100).toFixed(0)}%
                        </div>
                      </div>
                    ) : (
                      <span className="text-[var(--ssa-ink-muted)]">-</span>
                    )}
                  </Td>
                  <Td>
                    {row.hseStatus === 'EXPIRED' ? (
                      <Badge variant="danger">
                        <ShieldAlert size={11} aria-hidden="true" /> EXPIRED
                      </Badge>
                    ) : row.hseStatus === 'EXPIRING_SOON' ? (
                      <Badge variant="warning">EXPIRING</Badge>
                    ) : (
                      <Badge variant="sage">VALID</Badge>
                    )}
                  </Td>
                  <Td className="text-right">
                    {row.latestLog?.photoUrl ? (
                      <button
                        type="button"
                        onClick={() => setPreviewRow(row)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--ssa-border)] bg-[var(--ssa-surface-subtle)] hover:bg-[var(--ssa-amber-soft)] text-xs font-mono font-semibold text-[var(--ssa-orange-text)]"
                        aria-label={`Lihat foto absensi ${row.fullName}`}
                      >
                        <Camera size={14} aria-hidden="true" />
                        <span>Lihat</span>
                      </button>
                    ) : (
                      <span className="text-xs font-mono text-[var(--ssa-ink-muted)]">-</span>
                    )}
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
      </TableContainer>

      <Modal
        open={previewRow !== null}
        onClose={() => setPreviewRow(null)}
        title={previewRow ? `Foto Absensi · ${previewRow.fullName}` : 'Foto Absensi'}
      >
        {previewRow?.latestLog?.photoUrl && (
          <div className="space-y-4">
            <Image
              src={previewRow.latestLog.photoUrl}
              alt={`Foto absensi ${previewRow.fullName}`}
              width={560}
              height={420}
              unoptimized
              className="w-full max-h-[70dvh] h-auto rounded-[var(--radius-md)] border border-[var(--ssa-border)] object-contain bg-[var(--ssa-ink)]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono bg-[var(--ssa-surface-subtle)] p-3 rounded-[var(--radius-md)] border border-[var(--ssa-border)] tabular-nums">
              <div>
                <span className="text-[var(--ssa-ink-muted)]">NIK:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">{previewRow.nik}</strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Divisi:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">{previewRow.division}</strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Jarak GPS:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">
                  {Math.round(previewRow.latestLog.distanceM)}m
                </strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Liveness:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">
                  {(previewRow.latestLog.livenessScore * 100).toFixed(0)}%
                </strong>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
