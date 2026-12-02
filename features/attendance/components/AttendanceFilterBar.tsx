'use client';

import React from 'react';
import { Card, Input, Select } from '@/components/ui';
import type { DivisionSummary } from '../types';

interface AttendanceFilterBarProps {
  date: string;
  division: string;
  status: string;
  projectId: string;
  activeProjectId: string;
  byDivision: DivisionSummary[];
  projects: { id: string; code: string; name: string }[];
  onDateChange: (val: string) => void;
  onDivisionChange: (val: string) => void;
  onStatusChange: (val: string) => void;
  onProjectChange: (val: string) => void;
}

export function AttendanceFilterBar({
  date,
  division,
  status,
  projectId,
  activeProjectId,
  byDivision,
  projects,
  onDateChange,
  onDivisionChange,
  onStatusChange,
  onProjectChange,
}: AttendanceFilterBarProps) {
  return (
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
            onChange={(e) => onDateChange(e.target.value)}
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
            onChange={(e) => onDivisionChange(e.target.value)}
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
            onChange={(e) => onStatusChange(e.target.value)}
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
            onChange={(e) => onProjectChange(e.target.value)}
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
  );
}
