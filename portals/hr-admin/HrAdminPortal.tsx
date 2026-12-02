'use client';

import React from 'react';
import { PortalOverviewShell, usePortalOverview } from '../shared/PortalOverviewShell';
import { HrCommandWidgets } from './components/HrCommandWidgets';

export function HrAdminPortal() {
  const stats = usePortalOverview();
  return <PortalOverviewShell stats={stats} highlightSlot={<HrCommandWidgets stats={stats} />} />;
}
