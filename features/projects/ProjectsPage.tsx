'use client';

import React, { useState } from 'react';
import { FolderKanban, Plus } from 'lucide-react';
import { useERP, SsaProject } from '@/lib/erpContext';
import { Button, PageHeader } from '@/components/ui';
import { ProjectCard } from './components/ProjectCard';
import { ProjectFormModal, ProjectFormValues } from './components/ProjectFormModal';

export function ProjectsPage() {
  const { user, projects, regions, activeProjectId, setActiveProjectId, refreshContext, showToast, wibYear } =
    useERP();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SsaProject | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [form, setForm] = useState<ProjectFormValues>({
    code: '',
    name: '',
    clientName: '',
    regionId: '',
    siteAddress: '',
    siteLat: '-6.2146',
    siteLng: '106.3827',
    geofenceRadiusM: '350',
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
      code: `PRJ-SSA-${wibYear}-00${projects.length + 1}`,
      name: '',
      clientName: '',
      regionId: regions[0]?.id ?? '',
      siteAddress: '',
      siteLat: '-6.2146',
      siteLng: '106.3827',
      geofenceRadiusM: '350',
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
        {projects.map((proj) => (
          <ProjectCard
            key={proj.id}
            project={proj}
            isCurrent={proj.id === activeProjectId}
            canEdit={canEdit}
            onEdit={openEdit}
            onSetActive={setActiveProjectId}
          />
        ))}
      </div>

      <ProjectFormModal
        open={modalOpen}
        editing={editing}
        form={form}
        regions={regions}
        busy={busy}
        errorMsg={errorMsg}
        onClose={() => setModalOpen(false)}
        onChange={setForm}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
