'use client';

import React from 'react';
import { EngineeringDivisionHighlight } from '../../shared/EngineeringDivisionHighlight';
import type { OverviewStats } from '../../shared/PortalOverviewShell';

export function MechanicalBoqFocusCard({ stats }: { stats: OverviewStats | null }) {
  return (
    <EngineeringDivisionHighlight
      stats={stats}
      role="ENG_MECHANICAL"
      divisionTitle="Mechanical & Piping Engineering Portal"
    />
  );
}
