import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireVendorSession } from '@/lib/auth';

export async function GET() {
  const auth = await requireVendorSession();
  if (auth.errorResponse) return auth.errorResponse;
  const orders = await prisma.purchaseOrder.findMany({ where: { supplierId: auth.session.supplierId }, select: { id: true, poNumber: true, inquiryId: true, projectId: true, amount: true, items: true, status: true, createdAt: true, project: { select: { code: true, name: true } }, deliveryDocs: true }, orderBy: { createdAt: 'desc' } });
  return NextResponse.json({ orders: orders.map((order) => ({ ...order, amount: Number(order.amount), createdAt: order.createdAt.toISOString() })) });
}
