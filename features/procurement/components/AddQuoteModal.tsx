'use client';

import React from 'react';
import { Button, Field, Input, Modal, Select } from '@/components/ui';
import type { PurchaseRequestRow, SupplierRef } from '../types';

export interface QuoteFormValues {
  supplierId: string;
  quotedAmount: string;
  leadTimeDays: string;
  notes: string;
}

interface AddQuoteModalProps {
  pr: PurchaseRequestRow | null;
  suppliers: SupplierRef[];
  form: QuoteFormValues;
  busy: boolean;
  onClose: () => void;
  onChange: (next: QuoteFormValues) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function AddQuoteModal({
  pr,
  suppliers,
  form,
  busy,
  onClose,
  onChange,
  onSubmit,
}: AddQuoteModalProps) {
  return (
    <Modal
      open={Boolean(pr)}
      onClose={onClose}
      title="Submit Vendor Quote"
      subtitle={pr?.prNumber}
      maxWidthClass="max-w-md"
    >
      {pr && (
        <form onSubmit={onSubmit} className="space-y-4">
          <Field id="quote-supplier" label="Supplier">
            <Select
              id="quote-supplier"
              value={form.supplierId}
              onChange={(e) => onChange({ ...form, supplierId: e.target.value })}
              required
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.code}] {s.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field id="quote-amount" label="Quoted Amount (IDR)">
            <Input
              id="quote-amount"
              type="number"
              min="1"
              step="1000"
              value={form.quotedAmount}
              onChange={(e) => onChange({ ...form, quotedAmount: e.target.value })}
              placeholder={String(pr.totalEstimate)}
              className="font-mono tabular-nums"
              required
            />
          </Field>

          <Field id="quote-leadtime" label="Lead Time (Days)">
            <Input
              id="quote-leadtime"
              type="number"
              min="1"
              max="365"
              value={form.leadTimeDays}
              onChange={(e) => onChange({ ...form, leadTimeDays: e.target.value })}
              className="font-mono tabular-nums"
              required
            />
          </Field>

          <Field id="quote-notes" label="Notes">
            <Input
              id="quote-notes"
              type="text"
              value={form.notes}
              onChange={(e) => onChange({ ...form, notes: e.target.value })}
              placeholder="Delivery terms, mill cert, warranty"
            />
          </Field>

          <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={busy}>
              {busy ? 'Saving...' : 'Save Quote'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
