'use client';

import React from 'react';
import { Database, Edit3, MapPin } from 'lucide-react';
import type { SsaProject } from '@/lib/erpContext';
import { getBpsSyncSourceMeta } from '@/lib/format';
import { Badge, Button, Card } from '@/components/ui';

interface ProjectCardProps {
  project: SsaProject;
  isCurrent: boolean;
  canEdit: boolean;
  onEdit: (proj: SsaProject) => void;
  onSetActive: (projectId: string) => void;
}

export function ProjectCard({
  project,
  isCurrent,
  canEdit,
  onEdit,
  onSetActive,
}: ProjectCardProps) {
  const syncMeta = getBpsSyncSourceMeta(project.region.syncSource);

  return (
    <Card highlighted={isCurrent} className="p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="olive">{project.code}</Badge>
            <Badge variant="sage">{project.region.code}</Badge>
            {isCurrent && <Badge variant="lemon">ACTIVE CONTEXT</Badge>}
          </div>
          <h3 className="text-lg font-bold text-[var(--ssa-ink)] mt-2">{project.name}</h3>
          <p className="text-sm text-[var(--ssa-ink-muted)]">Client: {project.clientName}</p>
        </div>

        {canEdit && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onEdit(project)}
            aria-label={`Edit ${project.code}`}
            className="min-w-[44px] min-h-[44px] px-2.5"
          >
            <Edit3 size={16} aria-hidden="true" />
          </Button>
        )}
      </div>

      <div className="mt-4 pt-4 border-t border-[var(--ssa-border)] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div>
          <span className="text-[var(--ssa-ink-muted)] block">Site Address</span>
          <span className="text-[var(--ssa-ink)] font-medium">{project.siteAddress}</span>
        </div>
        <div>
          <span className="text-[var(--ssa-ink-muted)] block">GPS Geofence</span>
          <span className="font-mono text-[var(--ssa-ink)] tabular-nums flex items-center gap-1 mt-0.5">
            <MapPin
              size={12}
              className="text-[var(--ssa-orange-text)] shrink-0"
              aria-hidden="true"
            />
            {Number(project.siteLat).toFixed(4)}, {Number(project.siteLng).toFixed(4)} (
            {project.geofenceRadiusM}m)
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
              Mat {Number(project.region.materialIndex).toFixed(2)}x | Upah{' '}
              {Number(project.region.laborIndex).toFixed(2)}x | IKK BPS{' '}
              {project.region.ikkValue !== null && project.region.ikkValue !== undefined
                ? Number(project.region.ikkValue).toFixed(2)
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
          <Button variant="outline" fullWidth onClick={() => onSetActive(project.id)}>
            Set as Active Project Context
          </Button>
        </div>
      )}
    </Card>
  );
}
