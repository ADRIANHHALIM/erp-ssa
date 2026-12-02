'use client';

import React from 'react';
import type { SsaProject, SsaRegion } from '@/lib/erpContext';
import { Alert, Button, Field, Input, Modal, Select } from '@/components/ui';

export interface ProjectFormValues {
  code: string;
  name: string;
  clientName: string;
  regionId: string;
  siteAddress: string;
  siteLat: string;
  siteLng: string;
  geofenceRadiusM: string;
}

interface ProjectFormModalProps {
  open: boolean;
  editing: SsaProject | null;
  form: ProjectFormValues;
  regions: SsaRegion[];
  busy: boolean;
  errorMsg: string | null;
  onClose: () => void;
  onChange: (next: ProjectFormValues) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function ProjectFormModal({
  open,
  editing,
  form,
  regions,
  busy,
  errorMsg,
  onClose,
  onChange,
  onSubmit,
}: ProjectFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `Edit ${editing.code}` : 'Create EPC Project'}
    >
      {errorMsg && (
        <Alert variant="danger" className="mb-4">
          {errorMsg}
        </Alert>
      )}

      <form id="project-modal-form" onSubmit={onSubmit} className="space-y-3.5">
        {!editing && (
          <Field id="proj-code" label="Project Code">
            <Input
              id="proj-code"
              type="text"
              value={form.code}
              onChange={(e) => onChange({ ...form, code: e.target.value })}
              className="font-mono"
              required
            />
          </Field>
        )}

        <Field id="proj-name" label="Project Name">
          <Input
            id="proj-name"
            type="text"
            value={form.name}
            onChange={(e) => onChange({ ...form, name: e.target.value })}
            required
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="proj-client" label="Client">
            <Input
              id="proj-client"
              type="text"
              value={form.clientName}
              onChange={(e) => onChange({ ...form, clientName: e.target.value })}
              required
            />
          </Field>
          <Field id="proj-region" label="Pricing Region">
            <Select
              id="proj-region"
              value={form.regionId}
              onChange={(e) => onChange({ ...form, regionId: e.target.value })}
              required
            >
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field id="proj-address" label="Site Address">
          <Input
            id="proj-address"
            type="text"
            value={form.siteAddress}
            onChange={(e) => onChange({ ...form, siteAddress: e.target.value })}
            required
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field id="proj-lat" label="Latitude">
            <Input
              id="proj-lat"
              type="number"
              step="any"
              value={form.siteLat}
              onChange={(e) => onChange({ ...form, siteLat: e.target.value })}
              className="font-mono tabular-nums"
              required
            />
          </Field>
          <Field id="proj-lng" label="Longitude">
            <Input
              id="proj-lng"
              type="number"
              step="any"
              value={form.siteLng}
              onChange={(e) => onChange({ ...form, siteLng: e.target.value })}
              className="font-mono tabular-nums"
              required
            />
          </Field>
          <Field id="proj-radius" label="Radius (m)">
            <Input
              id="proj-radius"
              type="number"
              min="10"
              max="5000"
              value={form.geofenceRadiusM}
              onChange={(e) => onChange({ ...form, geofenceRadiusM: e.target.value })}
              className="font-mono tabular-nums"
              required
            />
          </Field>
        </div>

        <div className="pt-3 flex flex-col-reverse sm:flex-row justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={busy}>
            {busy ? 'Saving...' : 'Save Project'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
