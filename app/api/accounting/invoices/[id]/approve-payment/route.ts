import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const schema = z.object({ stage: z.enum(['SCHEDULED', 'PAID']), deliveryDocId: z.string().uuid().optional(), overrideReason: z.string().min(10).max(2000).optional() });
function qty(items: unknown): number { return Array.isArray(items) ? items.reduce<number>((sum, item) => sum + (item && typeof item === 'object' ? Number((item as Record<string, unknown>).quantity ?? 0) : 0), 0) : 0; }
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['ACCOUNTING']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid payment decision', issues: parsed.error.flatten() }, { status: 400 });
  const { id } = await params;
  const invoice = await prisma.vendorInvoice.findUnique({ where: { id }, include: { purchaseOrder: { include: { deliveryDocs: true } } } });
  if (!invoice?.purchaseOrder) return NextResponse.json({ error: 'Invoice or linked purchase order not found' }, { status: 404 });
  if (parsed.data.stage === 'PAID' && invoice.status !== 'SCHEDULED') return NextResponse.json({ error: 'Only scheduled invoices can be marked paid' }, { status: 409 });
  const delivery = parsed.data.deliveryDocId ? invoice.purchaseOrder.deliveryDocs.find((doc) => doc.id === parsed.data.deliveryDocId) : invoice.purchaseOrder.deliveryDocs.find((doc) => doc.status === 'VERIFIED');
  const amountVariance = Number(invoice.invoiceAmount) - Number(invoice.purchaseOrder.amount);
  const quantityVariance = delivery ? Number(delivery.acceptedQty ?? qty(invoice.purchaseOrder.items)) - qty(invoice.purchaseOrder.items) : 0;
  const discrepant = !delivery || delivery.status !== 'VERIFIED' || Math.abs(amountVariance) > 0.01 || Math.abs(quantityVariance) > 0.001;
  if (discrepant && !parsed.data.overrideReason?.trim()) return NextResponse.json({ error: 'Payment is blocked by a match discrepancy; explicit overrideReason is required', amountVariance, quantityVariance, deliveryStatus: delivery?.status ?? 'MISSING' }, { status: 409 });
  const updated = await prisma.$transaction(async (tx) => {
    if (delivery) await tx.threeWayMatchRecord.upsert({ where: { purchaseOrderId_deliveryDocId_invoiceId: { purchaseOrderId: invoice.purchaseOrderId!, deliveryDocId: delivery.id, invoiceId: invoice.id } }, create: { purchaseOrderId: invoice.purchaseOrderId!, deliveryDocId: delivery.id, invoiceId: invoice.id, status: discrepant ? 'OVERRIDDEN' : 'MATCHED', amountVariance, quantityVariance, overrideReason: parsed.data.overrideReason ?? null, checkedById: auth.session.sub }, update: { status: discrepant ? 'OVERRIDDEN' : 'MATCHED', amountVariance, quantityVariance, overrideReason: parsed.data.overrideReason ?? null, checkedById: auth.session.sub, checkedAt: new Date() } });
    const result = await tx.vendorInvoice.update({ where: { id: invoice.id }, data: { status: parsed.data.stage } });
    if (parsed.data.stage === 'PAID') await tx.purchaseOrder.update({ where: { id: invoice.purchaseOrderId! }, data: { status: 'PAID' } });
    await tx.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: `VENDOR_PAYMENT_${parsed.data.stage}`, entityType: 'VendorInvoice', entityId: invoice.id, projectId: invoice.purchaseOrder?.projectId, metadata: { purchaseOrderId: invoice.purchaseOrderId, deliveryDocId: delivery?.id ?? null, amountVariance, quantityVariance, overrideReason: parsed.data.overrideReason ?? null, timezone: 'Asia/Jakarta' } } });
    return result;
  });
  return NextResponse.json({ invoice: { id: updated.id, invoiceNo: updated.invoiceNo, status: updated.status }, matchStatus: discrepant ? 'OVERRIDDEN' : 'MATCHED', amountVariance, quantityVariance });
}
