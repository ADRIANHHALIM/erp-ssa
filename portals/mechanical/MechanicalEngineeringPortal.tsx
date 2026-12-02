'use client';

import React from 'react';
import { PortalOverviewShell, usePortalOverview } from '../shared/PortalOverviewShell';
import { MechanicalBoqFocusCard } from './components/MechanicalBoqFocusCard';

export function MechanicalEngineeringPortal() {
  const stats = usePortalOverview();
  return (
    <PortalOverviewShell
      stats={stats}
      highlightSlot={<MechanicalBoqFocusCard stats={stats} />}
    />
  );
}
