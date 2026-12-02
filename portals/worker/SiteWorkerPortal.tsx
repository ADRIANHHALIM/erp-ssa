'use client';

import React from 'react';
import { PortalOverviewShell, usePortalOverview } from '../shared/PortalOverviewShell';
import { WorkerFieldWidgets } from './components/WorkerFieldWidgets';

export function SiteWorkerPortal() {
  const stats = usePortalOverview();
  return (
    <PortalOverviewShell
      stats={stats}
      showKpiGrid={false}
      highlightSlot={<WorkerFieldWidgets />}
    />
  );
}
