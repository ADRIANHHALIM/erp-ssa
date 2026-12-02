'use client';

import React from 'react';
import { PortalOverviewShell, usePortalOverview } from '../shared/PortalOverviewShell';
import { EstimatorPricingWidgets } from './components/EstimatorPricingWidgets';

export function EstimatorPortal() {
  const stats = usePortalOverview();
  return (
    <PortalOverviewShell stats={stats} highlightSlot={<EstimatorPricingWidgets stats={stats} />} />
  );
}
