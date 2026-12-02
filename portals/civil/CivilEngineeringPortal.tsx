'use client';

import React from 'react';
import { PortalOverviewShell, usePortalOverview } from '../shared/PortalOverviewShell';
import { CivilBoqFocusCard } from './components/CivilBoqFocusCard';

export function CivilEngineeringPortal() {
  const stats = usePortalOverview();
  return (
    <PortalOverviewShell stats={stats} highlightSlot={<CivilBoqFocusCard stats={stats} />} />
  );
}
