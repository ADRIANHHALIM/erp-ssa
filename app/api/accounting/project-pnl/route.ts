import { NextResponse } from 'next/server';
import { requireApiSession } from '@/lib/auth';
import { getProjectPnl } from '@/lib/project-pnl';

export async function GET() {
  const auth = await requireApiSession(['ACCOUNTING', 'DIRECTOR', 'HR_ADMIN', 'ESTIMATOR']);
  if (auth.errorResponse) return auth.errorResponse;
  const result = await getProjectPnl();
  return NextResponse.json({ ...result, chart: { categories: result.projects.map((project) => ({ label: project.projectCode, fullLabel: project.projectName, key: project.projectId })), bars: [{ name: 'RAB Budget', values: result.projects.map((project) => project.rabBudget) }, { name: 'Aktual (PO + HR)', values: result.projects.map((project) => project.actualCost) }], lines: [{ name: 'Cash-In', values: result.projects.map((project) => project.cashIn) }] } });
}
