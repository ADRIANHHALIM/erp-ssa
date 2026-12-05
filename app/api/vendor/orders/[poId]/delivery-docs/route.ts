import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireVendorSession } from '@/lib/auth';
import { buildCategorizedKey, putObject } from '@/lib/storage';

export async function POST(request: NextRequest, { params }: { params: Promise<{ poId: string }> }) {
  const auth = await requireVendorSession();
  if (auth.errorResponse) return auth.errorResponse;
  const { poId } = await params;
  const po = await prisma.purchaseOrder.findFirst({ where: { id: poId, supplierId: auth.session.supplierId }, select: { id: true } });
  if (!po) return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 });
  const form = await request.formData(); const file = form.get('file'); const documentType = String(form.get('documentType') ?? 'SURAT_JALAN');
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: 'File is required' }, { status: 400 });
  if (file.size > 25 * 1024 * 1024) return NextResponse.json({ error: 'File must not exceed 25 MB' }, { status: 413 });
  if (!['SURAT_JALAN', 'PACKING_LIST', 'MILL_CERTIFICATE'].includes(documentType)) return NextResponse.json({ error: 'Unsupported delivery document type' }, { status: 400 });
  const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  const key = buildCategorizedKey('documents', poId, `${documentType}-${randomBytes(8).toString('hex')}.${ext}`);
  await putObject({ key, body: Buffer.from(await file.arrayBuffer()), contentType: file.type || 'application/octet-stream' });
  const doc = await prisma.vendorDeliveryDoc.create({ data: { supplierId: auth.session.supplierId, purchaseOrderId: poId, fileKey: key, documentType, status: 'PENDING' } });
  await prisma.auditLog.create({ data: { actorId: auth.session.sub, actorRole: 'VENDOR', action: 'VENDOR_DELIVERY_DOC_UPLOADED', entityType: 'VendorDeliveryDoc', entityId: doc.id, metadata: { purchaseOrderId: poId, documentType, timezone: 'Asia/Jakarta' } } });
  return NextResponse.json({ document: { id: doc.id, status: doc.status, createdAt: doc.createdAt.toISOString() } }, { status: 201 });
}
