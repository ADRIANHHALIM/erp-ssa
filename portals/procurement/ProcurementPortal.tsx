'use client';

import React from 'react';
import { PortalOverviewShell, usePortalOverview } from '../shared/PortalOverviewShell';
import { ProcurementPipelineWidgets } from './components/ProcurementPipelineWidgets';

export function ProcurementPortal() {
  const stats = usePortalOverview();
  return (
    <PortalOverviewShell
      stats={stats}
      highlightSlot={<ProcurementPipelineWidgets stats={stats} />}
    />
  );
}
