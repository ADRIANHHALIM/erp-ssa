import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

export async function GET() {
  const auth = await requireApiSession(['DOC_CONTROL', 'HR_ADMIN', 'ACCOUNTING']);
  if (auth.errorResponse) return auth.errorResponse;
  const documents = await prisma.vendorDeliveryDoc.findMany({ where: { status: 'PENDING' }, include: { purchaseOrder: { select: { poNumber: true, project: { select: { code: true, name: true } } } } }, orderBy: { createdAt: 'asc' } });
  return NextResponse.json({ documents });
}
