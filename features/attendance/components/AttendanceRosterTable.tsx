'use client';

import React, { useState } from 'react';
import { Camera, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import {
  Badge,
  Table,
  TableContainer,
  TablePaginationBar,
  TableSearchToolbar,
  Td,
  Th,
  Thead,
} from '@/components/ui';
import type { RosterRow } from '../types';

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

function PhotoThumbnail({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <Camera size={14} aria-hidden="true" />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="w-8 h-8 rounded object-cover border border-[var(--ssa-border)] bg-[var(--ssa-ink)] shrink-0"
    />
  );
}

interface AttendanceRosterTableProps {
  roster: RosterRow[];
  loading: boolean;
  dateLabel: string;
  isHolidayOrWeekend?: boolean;
  holidayName?: string | null;
  onPreviewPhoto: (row: RosterRow) => void;
}

export function AttendanceRosterTable({
  roster,
  loading,
  dateLabel,
  isHolidayOrWeekend = false,
  holidayName = null,
  onPreviewPhoto,
}: AttendanceRosterTableProps) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const q = search.trim().toLowerCase();
  const filtered = q
    ? roster.filter(
        (r) =>
          r.fullName.toLowerCase().includes(q) ||
          r.nik.toLowerCase().includes(q) ||
          r.division.toLowerCase().includes(q)
      )
    : roster;
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <TableContainer label="Roster Kehadiran Lintas Divisi">
      <div className="px-5 py-3.5 border-b border-[var(--ssa-border)] flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[var(--ssa-ink)]">
            Roster Kehadiran Lintas Divisi
          </h3>
          <p className="text-xs text-[var(--ssa-ink-muted)]">
            Menampilkan {filtered.length} karyawan untuk tanggal {dateLabel}
          </p>
        </div>
        <Badge variant="sage">{filtered.length} karyawan</Badge>
      </div>
      <TableSearchToolbar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        totalCount={roster.length}
        filteredCount={filtered.length}
      />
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
          ) : paged.length === 0 ? (
            <tr>
              <Td colSpan={8} className="text-center py-8 text-[var(--ssa-ink-muted)]">
                Tidak ada data karyawan yang sesuai dengan filter saat ini.
              </Td>
            </tr>
          ) : (
            paged.map((row) => (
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
                    <div className="space-y-1">
                      {row.hasCheckedOut ? (
                        <Badge variant="success">
                          <CheckCircle2 size={11} aria-hidden="true" /> Selesai Shift
                        </Badge>
                      ) : row.missingClockOut ? (
                        <Badge variant="danger">
                          <Clock size={11} aria-hidden="true" /> Belum Clock-Out
                        </Badge>
                      ) : (
                        <Badge variant="sage">
                          <CheckCircle2 size={11} aria-hidden="true" /> Sedang Bekerja
                        </Badge>
                      )}
                      {row.latestLog?.shiftStatus && (
                        <div>
                          <Badge
                            variant={
                              row.latestLog.shiftStatus === 'LATE' ||
                              row.latestLog.shiftStatus === 'EARLY_OUT'
                                ? 'warning'
                                : row.latestLog.shiftStatus === 'OVERTIME'
                                ? 'lemon'
                                : 'sage'
                            }
                          >
                            {row.latestLog.shiftStatus === 'LATE'
                              ? `LATE (${row.latestLog.lateMinutes ?? 0}m)`
                              : row.latestLog.shiftStatus === 'OVERTIME'
                              ? `OVERTIME (${row.latestLog.overtimeMinutes ?? 0}m)`
                              : row.latestLog.shiftStatus}
                          </Badge>
                        </div>
                      )}
                      {row.latestLog?.anomalyFlags && row.latestLog.anomalyFlags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {row.latestLog.anomalyFlags
                            .filter((f) => f !== 'HSE_EXPIRED')
                            .map((flag) => (
                              <Badge key={flag} variant="danger">
                                {flag}
                              </Badge>
                            ))}
                        </div>
                      )}
                    </div>
                  ) : row.onLeaveOrPtw ? (
                    <Badge variant="olive">
                      Cuti / PTW{row.leaveType ? ` (${row.leaveType})` : ''}
                    </Badge>
                  ) : isHolidayOrWeekend ? (
                    <Badge variant="neutral">
                      {holidayName ? `Hari Libur (${holidayName})` : 'Akhir Pekan'}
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
                      onClick={() => onPreviewPhoto(row)}
                      className="inline-flex items-center gap-2 px-2.5 py-1.5 min-h-[44px] rounded-md border border-[var(--ssa-border)] bg-[var(--ssa-surface-subtle)] hover:bg-[var(--ssa-amber-soft)] text-xs font-mono font-semibold text-[var(--ssa-orange-text)] cursor-pointer"
                      aria-label={`Lihat foto absensi ${row.fullName}`}
                    >
                      <PhotoThumbnail
                        src={row.latestLog.photoUrl}
                        alt={`Thumbnail ${row.fullName}`}
                      />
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
      <TablePaginationBar
        totalItems={filtered.length}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
    </TableContainer>
  );
}
