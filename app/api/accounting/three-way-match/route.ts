import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

function orderedQty(items: unknown): number { return Array.isArray(items) ? items.reduce<number>((sum, item) => sum + (item && typeof item === 'object' ? Number((item as Record<string, unknown>).quantity ?? 0) : 0), 0) : 0; }
function acceptedQty(value: number | null, items: unknown): number { return value === null ? orderedQty(items) : Number(value); }
export async function GET() {
  const auth = await requireApiSession(['ACCOUNTING', 'HR_ADMIN', 'DIRECTOR']);
  if (auth.errorResponse) return auth.errorResponse;
  const invoices = await prisma.vendorInvoice.findMany({
    where: { status: { not: 'PAID' } },
    include: { purchaseOrder: { include: {
      project: { select: { code: true, name: true } },
      supplier: { select: { name: true, code: true } },
      deliveryDocs: { orderBy: { createdAt: 'desc' } },
    } } },
    orderBy: { createdAt: 'asc' },
  });
  const rows = invoices.map((invoice) => {
    const po = invoice.purchaseOrder; const delivery = po?.deliveryDocs.find((doc) => doc.status === 'VERIFIED') ?? po?.deliveryDocs[0] ?? null;
    const poAmount = Number(po?.amount ?? 0); const invoiceAmount = Number(invoice.invoiceAmount);
    const qtyOrdered = orderedQty(po?.items); const qtyAccepted = delivery ? acceptedQty(delivery.acceptedQty === null ? null : Number(delivery.acceptedQty), po?.items) : 0;
    const amountVariance = invoiceAmount - poAmount; const quantityVariance = qtyAccepted - qtyOrdered;
    const status = !delivery || delivery.status !== 'VERIFIED' ? 'UNVERIFIED_DELIVERY' : Math.abs(quantityVariance) > 0.001 ? 'QTY_VARIANCE' : Math.abs(amountVariance) > 0.01 ? 'PRICE_VARIANCE' : 'MATCHED';
    return { id: invoice.id, invoiceNo: invoice.invoiceNo, invoiceAmount, status, purchaseOrder: po ? { id: po.id, poNumber: po.poNumber, amount: poAmount, status: po.status, project: po.project, supplier: po.supplier } : null, deliveryDoc: delivery ? { id: delivery.id, status: delivery.status, documentType: delivery.documentType, acceptedQty: delivery.acceptedQty === null ? null : Number(delivery.acceptedQty), reviewNotes: delivery.reviewNotes } : null, qtyOrdered, qtyAccepted, amountVariance, quantityVariance, paymentStatus: invoice.status, paymentStages: ['SUBMITTED', 'MATCHED', 'SCHEDULED', 'PAID'] };
  });
  return NextResponse.json({ matches: rows });
}
