import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('projectId');

  const now = new Date();
  const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [
    activeProjectsCount,
    boqs,
    openPrCount,
    issuedPoCount,
    totalEmployeesCount,
    hseExpiringCount,
    pendingOutboxCount,
  ] = await Promise.all([
    prisma.project.count({ where: { status: 'ACTIVE' } }),
    prisma.boqHeader.findMany({
      where: projectId ? { projectId } : undefined,
      select: { grandTotal: true, status: true },
    }),
    prisma.purchaseRequest.count({
      where: {
        ...(projectId ? { projectId } : {}),
        status: 'OPEN_BIDDING',
      },
    }),
    prisma.purchaseRequest.count({
      where: {
        ...(projectId ? { projectId } : {}),
        status: 'PO_ISSUED',
      },
    }),
    prisma.employee.count({
      where: projectId ? { assignedProjectId: projectId } : undefined,
    }),
    prisma.employee.count({
      where: {
        ...(projectId ? { assignedProjectId: projectId } : {}),
        hseCertExpiry: { lte: thirtyDaysFromNow },
      },
    }),
    prisma.webhookOutbox.count({
      where: {
        ...(projectId ? { projectId } : {}),
        status: 'PENDING',
      },
    }),
  ]);

  const totalBoqValue = boqs.reduce((sum, b) => sum + Number(b.grandTotal), 0);

  return NextResponse.json({
    overview: {
      activeProjectsCount,
      totalBoqCount: boqs.length,
      totalBoqValue,
      openPrCount,
      issuedPoCount,
      totalEmployeesCount,
      hseExpiringCount,
      pendingOutboxCount,
    },
  });
}
