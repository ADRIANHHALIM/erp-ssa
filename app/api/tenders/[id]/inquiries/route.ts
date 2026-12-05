import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
const schema = z.object({ boqVersionId: z.string().min(1), code: z.string().min(2), title: z.string().min(3), category: z.string().min(2), closingAt: z.string().datetime(), negotiationMode: z.enum(['BLIND_COUNTER_OFFER', 'RANK_ONLY_BAFO']), itemIds: z.array(z.string()).min(1), supplierIds: z.array(z.string()).optional() });
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['ESTIMATOR', 'PROCUREMENT']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid inquiry payload' }, { status: 400 });
  const { id: tenderId } = await params;
  if (!(await prisma.tenderPackage.findUnique({ where: { id: tenderId }, select: { id: true } }))) return NextResponse.json({ error: 'Tender not found' }, { status: 404 });
  const { supplierIds = [], ...data } = parsed.data;
  if (supplierIds.length) {
    const eligible = await prisma.supplier.findMany({ where: { id: { in: supplierIds }, kycStatus: 'VERIFIED' }, select: { id: true } });
    if (eligible.length !== new Set(supplierIds).size) return NextResponse.json({ error: 'RFQ invitations are limited to Legal-verified suppliers' }, { status: 409 });
  }
  const inquiry = await prisma.tenderInquiry.create({ data: { tenderId, ...data, closingAt: new Date(data.closingAt), status: 'SENT' } });
  if (supplierIds.length) await prisma.vendorRfqInvite.createMany({ data: supplierIds.map((supplierId) => ({ inquiryId: inquiry.id, supplierId })), skipDuplicates: true });
  return NextResponse.json({ inquiry, queuedFor: 'PROCUREMENT', boqItemIds: data.itemIds }, { status: 201 });
}
