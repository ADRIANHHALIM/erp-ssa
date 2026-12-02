'use client';

import React from 'react';
import { PortalOverviewShell, usePortalOverview } from '../shared/PortalOverviewShell';
import { EngineeringDivisionHighlight } from '../shared/EngineeringDivisionHighlight';

export function ElectricalEngineeringPortal() {
  const stats = usePortalOverview();
  return (
    <PortalOverviewShell
      stats={stats}
      highlightSlot={
        <EngineeringDivisionHighlight
          stats={stats}
          role="ENG_ELECTRICAL"
          divisionTitle="Electrical & Instrumentation Portal"
        />
      }
    />
  );
}
