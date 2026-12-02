'use client';

import React from 'react';
import { PortalOverviewShell, usePortalOverview } from '../shared/PortalOverviewShell';
import { ElectricalBoqFocusCard } from './components/ElectricalBoqFocusCard';

export function ElectricalEngineeringPortal() {
  const stats = usePortalOverview();
  return (
    <PortalOverviewShell
      stats={stats}
      highlightSlot={<ElectricalBoqFocusCard stats={stats} />}
    />
  );
}
