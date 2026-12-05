'use client';

import React from 'react';
import { PortalOverviewShell, usePortalOverview } from '../shared/PortalOverviewShell';
import { DirectorDoaWidgets } from './components/DirectorDoaWidgets';
import { DirectorProjectMargin } from './components/DirectorProjectMargin';

export function DirectorPortal() {
  const stats = usePortalOverview();
  return <PortalOverviewShell stats={stats} highlightSlot={<><DirectorDoaWidgets stats={stats} /><DirectorProjectMargin /></>} />;
}
