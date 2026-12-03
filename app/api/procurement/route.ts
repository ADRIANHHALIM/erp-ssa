import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('projectId');

  const purchaseRequests = await prisma.purchaseRequest.findMany({
    where: projectId ? { projectId } : undefined,
    orderBy: { createdAt: 'desc' },
    include: {
      project: {
        select: { id: true, code: true, name: true },
      },
      boqHeader: {
        select: { id: true, title: true, version: true, grandTotal: true, grandTotalWithTax: true },
      },
      requestedBy: {
        select: { id: true, fullName: true, role: true },
      },
      approvedBy: {
        select: { id: true, fullName: true, role: true },
      },
      vendorQuotes: {
        include: {
          supplier: true,
        },
        orderBy: { quotedAmount: 'asc' },
      },
    },
  });

  const serialized = purchaseRequests.map((pr) => ({
    ...pr,
    totalEstimate: Number(pr.totalEstimate),
    boqHeader: pr.boqHeader
      ? {
          ...pr.boqHeader,
          grandTotal: Number(pr.boqHeader.grandTotal),
          grandTotalWithTax: Number(pr.boqHeader.grandTotalWithTax),
        }
      : null,
    vendorQuotes: pr.vendorQuotes.map((q) => ({
      ...q,
      quotedAmount: Number(q.quotedAmount),
      aiScore: q.aiScore !== null ? Number(q.aiScore) : null,
      supplier: {
        ...q.supplier,
        rating: Number(q.supplier.rating),
      },
    })),
  }));

  return NextResponse.json({ purchaseRequests: serialized });
}
