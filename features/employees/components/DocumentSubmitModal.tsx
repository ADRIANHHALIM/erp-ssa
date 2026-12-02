'use client';

import React from 'react';
import type { SsaProject } from '@/lib/erpContext';
import { Button, Field, Input, Modal, Select, Textarea } from '@/components/ui';
import type { EmployeeRow, LeaveFormValues, LeaveTypeOption } from '../types';

interface DocumentSubmitModalProps {
  open: boolean;
  isHrAdmin: boolean;
  employees: EmployeeRow[];
  projects: SsaProject[];
  form: LeaveFormValues;
  busy: boolean;
  onClose: () => void;
  onChange: (next: LeaveFormValues) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function DocumentSubmitModal({
  open,
  isHrAdmin,
  employees,
  projects,
  form,
  busy,
  onClose,
  onChange,
  onSubmit,
}: DocumentSubmitModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Submit Leave / Permit-to-Work">
      <form onSubmit={onSubmit} className="space-y-3.5">
        {isHrAdmin && (
          <Field id="leave-emp" label="Ajukan Untuk Karyawan / Diri Sendiri">
            <Select
              id="leave-emp"
              value={form.employeeId}
              onChange={(e) => {
                const chosen = employees.find((emp) => emp.id === e.target.value);
                onChange({
                  ...form,
                  employeeId: e.target.value,
                  recipientEmail: chosen?.email ?? form.recipientEmail,
                });
              }}
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.nik} : {emp.fullName}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field id="leave-proj" label="Project Site">
          <Select
            id="leave-proj"
            value={form.projectId}
            onChange={(e) => onChange({ ...form, projectId: e.target.value })}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} : {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="leave-type" label="Jenis Dokumen / Pengajuan">
          <Select
            id="leave-type"
            value={form.leaveType}
            onChange={(e) =>
              onChange({
                ...form,
                leaveType: e.target.value as LeaveTypeOption,
              })
            }
          >
            <option value="PERMIT_TO_WORK">PERMIT_TO_WORK (Izin Kerja K3 / Hot-Work)</option>
            <option value="SITE_ASSIGNMENT">SITE_ASSIGNMENT (Surat Tugas Lapangan)</option>
            <option value="HSE_CLEARANCE">HSE_CLEARANCE (Surat Keterangan K3)</option>
            <option value="ANNUAL">ANNUAL (Cuti Tahunan)</option>
            <option value="SICK">SICK (Izin Sakit)</option>
          </Select>
        </Field>
        <Field id="leave-email" label="Email Tujuan Pengiriman PDF (Opsional)">
          <Input
            id="leave-email"
            type="email"
            value={form.recipientEmail}
            onChange={(e) => onChange({ ...form, recipientEmail: e.target.value })}
            placeholder="nama@ptssa.co.id atau email pribadi untuk demo"
          />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="leave-start" label="Start Date">
            <Input
              id="leave-start"
              type="date"
              value={form.startDate}
              onChange={(e) => onChange({ ...form, startDate: e.target.value })}
              className="font-mono"
              required
            />
          </Field>
          <Field id="leave-end" label="End Date">
            <Input
              id="leave-end"
              type="date"
              value={form.endDate}
              onChange={(e) => onChange({ ...form, endDate: e.target.value })}
              className="font-mono"
              required
            />
          </Field>
        </div>
        <Field id="leave-reason" label="Reason">
          <Textarea
            id="leave-reason"
            rows={3}
            value={form.reason}
            onChange={(e) => onChange({ ...form, reason: e.target.value })}
            placeholder="Describe leave reason or hot-work permit scope"
            required
          />
        </Field>
        <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={busy}>
            {busy ? 'Submitting...' : 'Submit Request'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
