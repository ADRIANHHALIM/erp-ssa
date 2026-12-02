'use client';

import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { formatIdr } from '@/lib/format';
import { Badge, Table, TableContainer, Td, Th, Thead } from '@/components/ui';
import type { EmployeeRow } from '../types';

const HSE_VARIANT: Record<EmployeeRow['hseStatus'], 'success' | 'warning' | 'danger' | 'neutral'> = {
  VALID: 'success',
  EXPIRING_SOON: 'warning',
  EXPIRED: 'danger',
  NONE: 'neutral',
};

interface ManpowerHseTabProps {
  employees: EmployeeRow[];
}

export function ManpowerHseTab({ employees }: ManpowerHseTabProps) {
  return (
    <TableContainer label="Manpower & HSE Registry">
      <Table>
        <Thead>
          <tr>
            <Th>NIK &amp; Name</Th>
            <Th>Division / Role</Th>
            <Th>Assigned Site</Th>
            <Th>HSE Certification</Th>
            <Th numeric>Base Salary</Th>
          </tr>
        </Thead>
        <tbody className="divide-y divide-[var(--ssa-border)]">
          {employees.map((emp) => (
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
                    Exp: {emp.hseCertExpiry.slice(0, 10)}
                  </span>
                )}
              </Td>
              <Td numeric className="font-semibold text-[var(--ssa-ink)]">
                {formatIdr(emp.baseSalary)}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableContainer>
  );
}
