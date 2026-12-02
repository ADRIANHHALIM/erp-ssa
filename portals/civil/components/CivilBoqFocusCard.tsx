'use client';

import React from 'react';
import { EngineeringDivisionHighlight } from '../../shared/EngineeringDivisionHighlight';
import type { OverviewStats } from '../../shared/PortalOverviewShell';

export function CivilBoqFocusCard({ stats }: { stats: OverviewStats | null }) {
  return (
    <EngineeringDivisionHighlight
      stats={stats}
      role="ENG_CIVIL"
      divisionTitle="Civil & Structural Engineering Portal"
    />
  );
}
