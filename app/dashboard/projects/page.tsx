'use client';

import React, { useState } from 'react';
import { FolderKanban, Plus, MapPin, Edit3, X, AlertCircle, Database } from 'lucide-react';
import { useERP, SsaProject } from '@/lib/erpContext';
import { getBpsSyncSourceMeta } from '@/lib/format';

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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#525B66]">
            EPC Project Master · Region & Geofence Anchors
          </p>
          <h2 className="text-2xl font-bold text-[#1E242B] mt-0.5 flex items-center gap-2">
            <FolderKanban size={22} className="text-[#C2410C]" />
            <span>Projects & Site Geofences</span>
          </h2>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[44px] px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg flex items-center gap-2 cursor-pointer"
          >
            <Plus size={16} />
            <span>New EPC Project</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {projects.map((proj) => {
          const isCurrent = proj.id === activeProjectId;
          return (
            <div
              key={proj.id}
              className={`bg-[#FFFFFF] rounded-xl p-6 border transition-colors ${
                isCurrent ? 'border-[#C2410C] ring-1 ring-[#C2410C]/20' : 'border-[#D6D8DC]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded bg-[#1E242B] text-white tabular-nums">
                      {proj.code}
                    </span>
                    <span className="font-mono text-xs px-2.5 py-0.5 rounded bg-[#F7F6F2] border border-[#D6D8DC] text-[#1E242B]">
                      {proj.region.code}
                    </span>
                    {isCurrent && (
                      <span className="font-mono text-[11px] font-semibold text-[#C2410C]">
                        ACTIVE CONTEXT
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-[#1E242B] mt-2">{proj.name}</h3>
                  <p className="text-sm text-[#525B66]">Client: {proj.clientName}</p>
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openEdit(proj)}
                    aria-label={`Edit ${proj.code}`}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-[#D6D8DC] bg-[#F7F6F2] hover:border-[#C2410C] text-[#1E242B] cursor-pointer"
                  >
                    <Edit3 size={16} />
                  </button>
                )}
              </div>

              <div className="mt-4 pt-4 border-t border-[#D6D8DC] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[#525B66] block">Site Address</span>
                  <span className="text-[#1E242B] font-medium">{proj.siteAddress}</span>
                </div>
                <div>
                  <span className="text-[#525B66] block">GPS Geofence</span>
                  <span className="font-mono text-[#1E242B] tabular-nums flex items-center gap-1 mt-0.5">
                    <MapPin size={12} className="text-[#C2410C]" aria-hidden="true" />
                    {Number(proj.siteLat).toFixed(4)}, {Number(proj.siteLng).toFixed(4)} (
                    {proj.geofenceRadiusM}m)
                  </span>
                </div>
                <div className="sm:col-span-2 pt-2.5 border-t border-[#D6D8DC]/70 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[#1E242B] font-mono tabular-nums">
                    <Database size={13} className="text-[#C2410C] shrink-0" aria-hidden="true" />
                    <span>
                      Mat {Number(proj.region.materialIndex).toFixed(2)}x | Upah{' '}
                      {Number(proj.region.laborIndex).toFixed(2)}x | IKK BPS{' '}
                      {proj.region.ikkValue !== null && proj.region.ikkValue !== undefined
                        ? Number(proj.region.ikkValue).toFixed(2)
                        : '-'}
                    </span>
                  </div>
                  {(() => {
                    const syncMeta = getBpsSyncSourceMeta(proj.region.syncSource);
                    return (
                      <span
                        className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border ${syncMeta.badgeClass}`}
                      >
                        {syncMeta.label}
                      </span>
                    );
                  })()}
                </div>
              </div>

              {!isCurrent && (
                <div className="mt-4 pt-3 border-t border-[#D6D8DC]">
                  <button
                    type="button"
                    onClick={() => setActiveProjectId(proj.id)}
                    className="min-h-[44px] w-full rounded-lg border border-[#D6D8DC] bg-[#F7F6F2] hover:border-[#C2410C] text-xs font-semibold text-[#1E242B] cursor-pointer"
                  >
                    Set as Active Project Context
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#D6D8DC]">
              <h3 className="text-base font-bold text-[#1E242B]">
                {editing ? `Edit ${editing.code}` : 'Create EPC Project'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#525B66] hover:text-[#1E242B] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {errorMsg && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900">
                <AlertCircle size={15} />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              {!editing && (
                <div>
                  <label className="block text-xs font-medium text-[#1E242B] mb-1">
                    Project Code
                  </label>
                  <input
                    type="text"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#1E242B] mb-1">Project Name</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1E242B] mb-1">Client</label>
                  <input
                    type="text"
                    value={form.clientName}
                    onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E242B] mb-1">
                    Pricing Region
                  </label>
                  <select
                    value={form.regionId}
                    onChange={(e) => setForm({ ...form, regionId: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm"
                    required
                  >
                    {regions.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E242B] mb-1">Site Address</label>
                <input
                  type="text"
                  value={form.siteAddress}
                  onChange={(e) => setForm({ ...form, siteAddress: e.target.value })}
                  className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1E242B] mb-1">Latitude</label>
                  <input
                    type="number"
                    step="any"
                    value={form.siteLat}
                    onChange={(e) => setForm({ ...form, siteLat: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E242B] mb-1">Longitude</label>
                  <input
                    type="number"
                    step="any"
                    value={form.siteLng}
                    onChange={(e) => setForm({ ...form, siteLng: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E242B] mb-1">
                    Radius (m)
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="100"
                    value={form.geofenceRadiusM}
                    onChange={(e) => setForm({ ...form, geofenceRadiusM: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono tabular-nums"
                    required
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-lg border border-[#D6D8DC] text-sm font-medium text-[#1E242B] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] px-5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg cursor-pointer"
                >
                  {busy ? 'Saving...' : 'Save Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
