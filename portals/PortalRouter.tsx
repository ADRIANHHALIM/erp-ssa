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

function PortalLoadingSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat portal divisi">
      <Card className="p-6 space-y-3">
        <div className="h-5 w-40 rounded-lg bg-[#E2E8F0] animate-pulse" />
        <div className="h-7 w-72 rounded-lg bg-[#E2E8F0] animate-pulse" />
        <div className="h-4 w-96 max-w-full rounded-lg bg-[#E2E8F0] animate-pulse" />
      </Card>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((slot) => (
          <Card key={slot} className="p-5 space-y-3">
            <div className="h-4 w-24 rounded bg-[#E2E8F0] animate-pulse" />
            <div className="h-8 w-32 rounded bg-[#E2E8F0] animate-pulse" />
          </Card>
        ))}
      </div>
    </div>
  );
}

export function PortalRouter() {
  const { user, authStatus } = useERP();

  if (authStatus !== 'authenticated' || !user) {
    return <PortalLoadingSkeleton />;
  }

  switch (user.role) {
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
      return <SiteWorkerPortal />;
    case 'DOC_CONTROL':
      return <NewTeamPortal title="Document Control" description="Kelola revisi dokumen, transmittal, dan verifikasi BAST." />;
    case 'LEGAL':
      return <NewTeamPortal title="Legal & Contracts" description="Review kontrak dan pantau bank guarantee." />;
    case 'ACCOUNTING':
      return <NewTeamPortal title="Accounting & AP" description="Kelola invoice vendor dan proses pencocokan 3-way." />;
    default:
      return <PortalLoadingSkeleton />;
  }
}

function NewTeamPortal({ title, description }: { title: string; description: string }) {
  return <Card className="p-6"><h1 className="text-2xl font-semibold">{title}</h1><p className="mt-2 text-sm text-slate-600">{description}</p></Card>;
}
