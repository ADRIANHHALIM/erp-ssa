'use client';

import React from 'react';
import { Alert, Button, Field, Input, Modal } from '@/components/ui';

export interface SupplierFormValues {
  code: string;
  name: string;
  category: string;
  npwp: string;
  email: string;
  phone: string;
  paymentTerms: string;
}

interface SupplierFormModalProps {
  open: boolean;
  form: SupplierFormValues;
  busy: boolean;
  errorMsg: string | null;
  onClose: () => void;
  onChange: (next: SupplierFormValues) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function SupplierFormModal({
  open,
  form,
  busy,
  errorMsg,
  onClose,
  onChange,
  onSubmit,
}: SupplierFormModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Register EPC Supplier" maxWidthClass="max-w-md">
      {errorMsg && (
        <Alert variant="danger" className="mb-4">
          {errorMsg}
        </Alert>
      )}

      <form onSubmit={onSubmit} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="sup-code" label="Code">
            <Input
              id="sup-code"
              type="text"
              value={form.code}
              onChange={(e) => onChange({ ...form, code: e.target.value })}
              className="font-mono"
              required
            />
          </Field>
          <Field id="sup-category" label="Category">
            <Input
              id="sup-category"
              type="text"
              value={form.category}
              onChange={(e) => onChange({ ...form, category: e.target.value })}
              required
            />
          </Field>
        </div>

        <Field id="sup-name" label="Company Name">
          <Input
            id="sup-name"
            type="text"
            value={form.name}
            onChange={(e) => onChange({ ...form, name: e.target.value })}
            required
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="sup-npwp" label="NPWP">
            <Input
              id="sup-npwp"
              type="text"
              value={form.npwp}
              onChange={(e) => onChange({ ...form, npwp: e.target.value })}
              className="font-mono"
            />
          </Field>
          <Field id="sup-terms" label="Payment Terms">
            <Input
              id="sup-terms"
              type="text"
              value={form.paymentTerms}
              onChange={(e) => onChange({ ...form, paymentTerms: e.target.value })}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="sup-email" label="Email">
            <Input
              id="sup-email"
              type="email"
              value={form.email}
              onChange={(e) => onChange({ ...form, email: e.target.value })}
            />
          </Field>
          <Field id="sup-phone" label="Phone">
            <Input
              id="sup-phone"
              type="text"
              value={form.phone}
              onChange={(e) => onChange({ ...form, phone: e.target.value })}
            />
          </Field>
        </div>

        <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={busy}>
            {busy ? 'Saving...' : 'Save Supplier'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
