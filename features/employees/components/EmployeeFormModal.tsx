'use client';

import React from 'react';
import type { SsaProject } from '@/lib/erpContext';
import { Button, Field, Input, Modal, Select } from '@/components/ui';
import type { EmployeeFormValues } from '../types';

interface EmployeeFormModalProps {
  open: boolean;
  form: EmployeeFormValues;
  projects: SsaProject[];
  busy: boolean;
  onClose: () => void;
  onChange: (next: EmployeeFormValues) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function EmployeeFormModal({
  open,
  form,
  projects,
  busy,
  onClose,
  onChange,
  onSubmit,
}: EmployeeFormModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Register Employee">
      <form onSubmit={onSubmit} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="emp-nik" label="NIK">
            <Input
              id="emp-nik"
              type="text"
              value={form.nik}
              onChange={(e) => onChange({ ...form, nik: e.target.value })}
              className="font-mono"
              required
            />
          </Field>
          <Field id="emp-birth" label="Birth Date (PDF Pass)">
            <Input
              id="emp-birth"
              type="date"
              value={form.birthDate}
              onChange={(e) => onChange({ ...form, birthDate: e.target.value })}
              className="font-mono"
              required
            />
          </Field>
        </div>
        <Field id="emp-name" label="Full Name">
          <Input
            id="emp-name"
            type="text"
            value={form.fullName}
            onChange={(e) => onChange({ ...form, fullName: e.target.value })}
            required
          />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="emp-title" label="Job Title">
            <Input
              id="emp-title"
              type="text"
              value={form.jobTitle}
              onChange={(e) => onChange({ ...form, jobTitle: e.target.value })}
              required
            />
          </Field>
          <Field id="emp-salary" label="Base Salary (IDR)">
            <Input
              id="emp-salary"
              type="number"
              min="1000000"
              value={form.baseSalary}
              onChange={(e) => onChange({ ...form, baseSalary: e.target.value })}
              className="font-mono tabular-nums"
              required
            />
          </Field>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="emp-hse" label="HSE Certificate">
            <Input
              id="emp-hse"
              type="text"
              value={form.hseCertName}
              onChange={(e) => onChange({ ...form, hseCertName: e.target.value })}
              placeholder="e.g. Welder 6G BNSP"
            />
          </Field>
          <Field id="emp-hse-exp" label="HSE Expiry">
            <Input
              id="emp-hse-exp"
              type="date"
              value={form.hseCertExpiry}
              onChange={(e) => onChange({ ...form, hseCertExpiry: e.target.value })}
              className="font-mono"
            />
          </Field>
        </div>
        <Field id="emp-proj" label="Assigned Site">
          <Select
            id="emp-proj"
            value={form.assignedProjectId}
            onChange={(e) => onChange({ ...form, assignedProjectId: e.target.value })}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} : {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={busy}>
            {busy ? 'Saving...' : 'Save Employee'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
