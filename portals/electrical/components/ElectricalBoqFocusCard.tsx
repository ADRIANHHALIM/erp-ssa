'use client';

import React from 'react';
import { EngineeringDivisionHighlight } from '../../shared/EngineeringDivisionHighlight';
import type { OverviewStats } from '../../shared/PortalOverviewShell';

export function ElectricalBoqFocusCard({ stats }: { stats: OverviewStats | null }) {
  return (
    <EngineeringDivisionHighlight
      stats={stats}
      role="ENG_ELECTRICAL"
      divisionTitle="Electrical & Instrumentation Portal"
    />
  );
}
