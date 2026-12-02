'use client';

import React, { useState } from 'react';
import { FolderKanban, Plus, MapPin, Edit3, Database } from 'lucide-react';
import { useERP, SsaProject } from '@/lib/erpContext';
import { getBpsSyncSourceMeta } from '@/lib/format';
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
} from '@/components/ui';

export default function ProjectsPage() {
  const { user, projects, regions, activeProjectId, setActiveProjectId, refreshContext, showToast } =
    useERP();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SsaProject | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    code: '',
    name: '',
    clientName: '',
    regionId: '',
    siteAddress: '',
    siteLat: '-6.1789054',
    siteLng: '106.3284723',
    geofenceRadiusM: '100',
  });

  const canEdit = user
    ? ['HR_ADMIN', 'DIRECTOR', 'ESTIMATOR', 'ENG_CIVIL', 'ENG_MECHANICAL', 'ENG_ELECTRICAL'].includes(
        user.role
      )
    : false;

  const openCreate = () => {
    setEditing(null);
    setErrorMsg(null);
    setForm({
      code: `PRJ-SSA-2026-00${projects.length + 1}`,
      name: '',
      clientName: '',
      regionId: regions[0]?.id ?? '',
      siteAddress: '',
      siteLat: '-6.1789054',
      siteLng: '106.3284723',
      geofenceRadiusM: '100',
    });
    setModalOpen(true);
  };

  const openEdit = (proj: SsaProject) => {
    setEditing(proj);
    setErrorMsg(null);
    setForm({
      code: proj.code,
      name: proj.name,
      clientName: proj.clientName,
      regionId: proj.region.id,
      siteAddress: proj.siteAddress,
      siteLat: String(proj.siteLat),
      siteLng: String(proj.siteLng),
      geofenceRadiusM: String(proj.geofenceRadiusM),
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);

    try {
      const url = editing ? `/api/projects/${editing.id}` : '/api/projects';
      const method = editing ? 'PATCH' : 'POST';

      const payload = {
        ...(editing ? {} : { code: form.code }),
        name: form.name,
        clientName: form.clientName,
        regionId: form.regionId,
        siteAddress: form.siteAddress,
        siteLat: Number(form.siteLat),
        siteLng: Number(form.siteLng),
        geofenceRadiusM: Number(form.geofenceRadiusM),
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to save project');
        return;
      }

      setModalOpen(false);
      showToast(editing ? `Updated ${editing.code}` : `Created project ${form.code}`);
      await refreshContext();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="EPC Project Master · Region & Geofence Anchors"
        title="Projects & Site Geofences"
        icon={<FolderKanban size={18} />}
        actions={
          canEdit && (
            <Button variant="primary" onClick={openCreate}>
              <Plus size={16} aria-hidden="true" />
              <span>New EPC Project</span>
            </Button>
          )
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {projects.map((proj) => {
          const isCurrent = proj.id === activeProjectId;
          const syncMeta = getBpsSyncSourceMeta(proj.region.syncSource);
          return (
            <Card key={proj.id} highlighted={isCurrent} className="p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="olive">{proj.code}</Badge>
                    <Badge variant="sage">{proj.region.code}</Badge>
                    {isCurrent && <Badge variant="lemon">ACTIVE CONTEXT</Badge>}
                  </div>
                  <h3 className="text-lg font-bold text-[var(--ssa-ink)] mt-2">{proj.name}</h3>
                  <p className="text-sm text-[var(--ssa-ink-muted)]">Client: {proj.clientName}</p>
                </div>

                {canEdit && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEdit(proj)}
                    aria-label={`Edit ${proj.code}`}
                    className="min-w-[44px] min-h-[44px] px-2.5"
                  >
                    <Edit3 size={16} aria-hidden="true" />
                  </Button>
                )}
              </div>

              <div className="mt-4 pt-4 border-t border-[var(--ssa-border)] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[var(--ssa-ink-muted)] block">Site Address</span>
                  <span className="text-[var(--ssa-ink)] font-medium">{proj.siteAddress}</span>
                </div>
                <div>
                  <span className="text-[var(--ssa-ink-muted)] block">GPS Geofence</span>
                  <span className="font-mono text-[var(--ssa-ink)] tabular-nums flex items-center gap-1 mt-0.5">
                    <MapPin
                      size={12}
                      className="text-[var(--ssa-orange-text)] shrink-0"
                      aria-hidden="true"
                    />
                    {Number(proj.siteLat).toFixed(4)}, {Number(proj.siteLng).toFixed(4)} (
                    {proj.geofenceRadiusM}m)
                  </span>
                </div>
                <div className="sm:col-span-2 pt-2.5 border-t border-[var(--ssa-border)]/70 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[var(--ssa-ink)] font-mono tabular-nums">
                    <Database
                      size={13}
                      className="text-[var(--ssa-orange-text)] shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      Mat {Number(proj.region.materialIndex).toFixed(2)}x | Upah{' '}
                      {Number(proj.region.laborIndex).toFixed(2)}x | IKK BPS{' '}
                      {proj.region.ikkValue !== null && proj.region.ikkValue !== undefined
                        ? Number(proj.region.ikkValue).toFixed(2)
                        : '-'}
                    </span>
                  </div>
                  <span
                    className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border ${syncMeta.badgeClass}`}
                  >
                    {syncMeta.label}
                  </span>
                </div>
              </div>

              {!isCurrent && (
                <div className="mt-4 pt-3 border-t border-[var(--ssa-border)]">
                  <Button
                    variant="outline"
                    fullWidth
                    onClick={() => setActiveProjectId(proj.id)}
                  >
                    Set as Active Project Context
                  </Button>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.code}` : 'Create EPC Project'}
      >
        {errorMsg && (
          <Alert variant="danger" className="mb-4">
            {errorMsg}
          </Alert>
        )}

        <form id="project-modal-form" onSubmit={handleSubmit} className="space-y-3.5">
          {!editing && (
            <Field id="proj-code" label="Project Code">
              <Input
                id="proj-code"
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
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
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field id="proj-client" label="Client">
              <Input
                id="proj-client"
                type="text"
                value={form.clientName}
                onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                required
              />
            </Field>
            <Field id="proj-region" label="Pricing Region">
              <Select
                id="proj-region"
                value={form.regionId}
                onChange={(e) => setForm({ ...form, regionId: e.target.value })}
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
              onChange={(e) => setForm({ ...form, siteAddress: e.target.value })}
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
                onChange={(e) => setForm({ ...form, siteLat: e.target.value })}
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
                onChange={(e) => setForm({ ...form, siteLng: e.target.value })}
                className="font-mono tabular-nums"
                required
              />
            </Field>
            <Field id="proj-radius" label="Radius (m)">
              <Input
                id="proj-radius"
                type="number"
                min="10"
                max="100"
                value={form.geofenceRadiusM}
                onChange={(e) => setForm({ ...form, geofenceRadiusM: e.target.value })}
                className="font-mono tabular-nums"
                required
              />
            </Field>
          </div>

          <div className="pt-3 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={busy}>
              {busy ? 'Saving...' : 'Save Project'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
