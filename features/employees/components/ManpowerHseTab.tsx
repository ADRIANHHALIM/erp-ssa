'use client';

import React, { useState } from 'react';
import { RotateCcw, ShieldAlert } from 'lucide-react';
import { formatIdr, formatWibDate } from '@/lib/format';
import {
  Badge,
  Button,
  Table,
  TableContainer,
  TablePaginationBar,
  TableSearchToolbar,
  Td,
  Th,
  Thead,
} from '@/components/ui';
import type { EmployeeRow } from '../types';

const HSE_VARIANT: Record<EmployeeRow['hseStatus'], 'success' | 'warning' | 'danger' | 'neutral'> = {
  VALID: 'success',
  EXPIRING_SOON: 'warning',
  EXPIRED: 'danger',
  NONE: 'neutral',
};

interface ManpowerHseTabProps {
  employees: EmployeeRow[];
  isHrAdmin?: boolean;
  onResetFace?: (employeeId: string) => void;
}

export function ManpowerHseTab({
  employees,
  isHrAdmin = false,
  onResetFace,
}: ManpowerHseTabProps) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const q = search.trim().toLowerCase();
  const filtered = q
    ? employees.filter(
        (e) =>
          e.fullName.toLowerCase().includes(q) ||
          e.nik.toLowerCase().includes(q) ||
          e.division.toLowerCase().includes(q) ||
          (e.assignedProject?.code ?? '').toLowerCase().includes(q)
      )
    : employees;
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <TableContainer label="Manpower & HSE Registry">
      <TableSearchToolbar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        placeholder="Cari nama, NIK, divisi, atau site..."
        totalCount={employees.length}
        filteredCount={filtered.length}
      />
      <Table>
        <Thead>
          <tr>
            <Th>NIK &amp; Name</Th>
            <Th>Division / Role</Th>
            <Th>Assigned Site</Th>
            <Th>HSE Certification</Th>
            <Th>Biometrik 1:1</Th>
            <Th numeric>Base Salary</Th>
          </tr>
        </Thead>
        <tbody className="divide-y divide-[var(--ssa-border)]">
          {paged.map((emp) => (
            <tr key={emp.id} className="hover:bg-[var(--ssa-amber-soft)]/50">
              <Td>
                <span className="font-semibold text-[var(--ssa-ink)] block">{emp.fullName}</span>
                <span className="font-mono text-xs text-[var(--ssa-ink-muted)] tabular-nums">
                  {emp.nik}
                </span>
              </Td>
              <Td>
                <span className="text-[var(--ssa-ink)] block">{emp.jobTitle}</span>
                <span className="text-xs text-[var(--ssa-ink-muted)]">{emp.division}</span>
              </Td>
              <Td className="font-mono text-xs text-[var(--ssa-ink)]">
                {emp.assignedProject?.code ?? 'UNASSIGNED'}
              </Td>
              <Td>
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant={HSE_VARIANT[emp.hseStatus]}>
                    {emp.hseStatus === 'EXPIRED' && (
                      <ShieldAlert size={12} aria-hidden="true" />
                    )}
                    {emp.hseStatus}
                  </Badge>
                  <span className="text-xs text-[var(--ssa-ink)]">
                    {emp.hseCertName ?? 'No cert'}
                  </span>
                </div>
                {emp.hseCertExpiry && (
                  <span className="block text-[11px] font-mono text-[var(--ssa-ink-muted)] mt-0.5 tabular-nums">
                    Exp: {formatWibDate(emp.hseCertExpiry)}
                  </span>
                )}
              </Td>
              <Td>
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant={emp.faceEnrolled ? 'success' : 'neutral'}>
                    {emp.faceEnrolled ? 'Biometrik Terdaftar' : 'Belum Enroll'}
                  </Badge>
                  {isHrAdmin && emp.faceEnrolled && onResetFace && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onResetFace(emp.id)}
                    >
                      <RotateCcw size={12} aria-hidden="true" />
                      <span>Reset Wajah</span>
                    </Button>
                  )}
                </div>
              </Td>
              <Td numeric className="font-semibold text-[var(--ssa-ink)]">
                {formatIdr(emp.baseSalary)}
              </Td>
            </tr>
          ))}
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
