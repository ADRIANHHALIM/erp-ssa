'use client';

import React from 'react';
import { PortalOverviewShell, usePortalOverview } from '../shared/PortalOverviewShell';
import { EngineeringDivisionHighlight } from '../shared/EngineeringDivisionHighlight';

export function CivilEngineeringPortal() {
  const stats = usePortalOverview();
  return (
    <PortalOverviewShell
      stats={stats}
      highlightSlot={
        <EngineeringDivisionHighlight
          stats={stats}
          role="ENG_CIVIL"
          divisionTitle="Civil & Structural Engineering Portal"
        />
      }
    />
  );
}
