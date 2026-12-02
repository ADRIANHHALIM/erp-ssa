'use client';

import React from 'react';
import { useERP } from '@/lib/erpContext';
import { Card } from '@/components/ui';
import { HrAdminPortal } from './hr-admin/HrAdminPortal';
import { DirectorPortal } from './director/DirectorPortal';
import { EstimatorPortal } from './estimator/EstimatorPortal';
import { ProcurementPortal } from './procurement/ProcurementPortal';
import { CivilEngineeringPortal } from './civil/CivilEngineeringPortal';
import { MechanicalEngineeringPortal } from './mechanical/MechanicalEngineeringPortal';
import { ElectricalEngineeringPortal } from './electrical/ElectricalEngineeringPortal';
import { SiteWorkerPortal } from './worker/SiteWorkerPortal';

export function PortalRouter() {
  const { user, loading } = useERP();

  if (loading && !user) {
    return (
      <Card className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
        Loading division portal...
      </Card>
    );
  }

  switch (user?.role) {
    case 'HR_ADMIN':
      return <HrAdminPortal />;
    case 'DIRECTOR':
      return <DirectorPortal />;
    case 'ESTIMATOR':
      return <EstimatorPortal />;
    case 'PROCUREMENT':
      return <ProcurementPortal />;
    case 'ENG_CIVIL':
      return <CivilEngineeringPortal />;
    case 'ENG_MECHANICAL':
      return <MechanicalEngineeringPortal />;
    case 'ENG_ELECTRICAL':
      return <ElectricalEngineeringPortal />;
    case 'WORKER':
    default:
      return <SiteWorkerPortal />;
  }
}
