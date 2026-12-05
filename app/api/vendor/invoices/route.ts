import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireVendorSession } from '@/lib/auth';
import { buildCategorizedKey, putObject } from '@/lib/storage';

export async function GET() {
  const auth = await requireVendorSession();
  if (auth.errorResponse) return auth.errorResponse;
  const invoices = await prisma.vendorInvoice.findMany({ where: { supplierId: auth.session.supplierId }, orderBy: { createdAt: 'desc' }, select: { id: true, purchaseOrderId: true, invoiceNo: true, invoiceAmount: true, fileKey: true, status: true, createdAt: true } });
  return NextResponse.json({ invoices: invoices.map((invoice) => ({ ...invoice, invoiceAmount: Number(invoice.invoiceAmount), createdAt: invoice.createdAt.toISOString() })) });
}

export async function POST(request: NextRequest) {
  const auth = await requireVendorSession();
  if (auth.errorResponse) return auth.errorResponse;
  const form = await request.formData();
  const parsed = z.object({ poId: z.string().uuid(), invoiceNo: z.string().min(1).max(100), invoiceAmount: z.coerce.number().positive() }).safeParse({ poId: form.get('poId'), invoiceNo: form.get('invoiceNo'), invoiceAmount: form.get('invoiceAmount') });
  if (!parsed.success) return NextResponse.json({ error: 'Valid PO, invoice number, and positive amount are required' }, { status: 400 });
  const po = await prisma.purchaseOrder.findFirst({ where: { id: parsed.data.poId, supplierId: auth.session.supplierId }, select: { id: true } });
  if (!po) return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 });
  const invoice = form.get('invoice'); const taxFile = form.get('taxInvoice');
  if (!(invoice instanceof File) || !invoice.size || !(taxFile instanceof File) || !taxFile.size) return NextResponse.json({ error: 'Invoice and Faktur Pajak files are required' }, { status: 400 });
  if (invoice.size > 25 * 1024 * 1024 || taxFile.size > 25 * 1024 * 1024) return NextResponse.json({ error: 'Files must not exceed 25 MB' }, { status: 413 });
  const key = buildCategorizedKey('invoices', parsed.data.poId, `${randomBytes(8).toString('hex')}-${invoice.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`);
  const taxKey = buildCategorizedKey('invoices', parsed.data.poId, `${randomBytes(8).toString('hex')}-tax-${taxFile.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`);
  await Promise.all([putObject({ key, body: Buffer.from(await invoice.arrayBuffer()), contentType: invoice.type || 'application/octet-stream' }), putObject({ key: taxKey, body: Buffer.from(await taxFile.arrayBuffer()), contentType: taxFile.type || 'application/octet-stream' })]);
  const created = await prisma.vendorInvoice.create({ data: { supplierId: auth.session.supplierId, purchaseOrderId: po.id, invoiceNo: parsed.data.invoiceNo, invoiceAmount: parsed.data.invoiceAmount, fileKey: JSON.stringify({ invoice: key, taxInvoice: taxKey }), status: 'SUBMITTED' } });
  await prisma.auditLog.create({ data: { actorId: auth.session.sub, actorRole: 'VENDOR', action: 'VENDOR_INVOICE_SUBMITTED', entityType: 'VendorInvoice', entityId: created.id, metadata: { purchaseOrderId: po.id, invoiceNo: created.invoiceNo, status: created.status, timezone: 'Asia/Jakarta' } } });
  return NextResponse.json({ invoice: { id: created.id, invoiceNo: created.invoiceNo, status: created.status, paymentStages: ['SUBMITTED', 'MATCHED', 'SCHEDULED', 'PAID'], createdAt: created.createdAt.toISOString() } }, { status: 201 });
}
