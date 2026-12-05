import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const schema = z.object({ decision: z.enum(['VERIFIED', 'REJECTED']), notes: z.string().max(2000).optional(), acceptedQty: z.number().nonnegative().optional() });
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['DOC_CONTROL']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success || (parsed.data.decision === 'REJECTED' && !parsed.data.notes?.trim())) return NextResponse.json({ error: 'Decision is invalid; rejection requires notes' }, { status: 400 });
  const { id } = await params;
  const doc = await prisma.vendorDeliveryDoc.findFirst({ where: { id, status: 'PENDING' }, include: { purchaseOrder: { select: { projectId: true } } } });
  if (!doc) return NextResponse.json({ error: 'Pending delivery document not found' }, { status: 404 });
  const updated = await prisma.vendorDeliveryDoc.update({ where: { id }, data: { status: parsed.data.decision, reviewNotes: parsed.data.notes ?? null, acceptedQty: parsed.data.acceptedQty, verifiedById: auth.session.sub, verifiedAt: new Date() } });
  await prisma.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: `DELIVERY_DOC_${parsed.data.decision}`, entityType: 'VendorDeliveryDoc', entityId: id, projectId: doc.purchaseOrder?.projectId, metadata: { supplierId: doc.supplierId, acceptedQty: parsed.data.acceptedQty ?? null, notes: parsed.data.notes ?? null, timezone: 'Asia/Jakarta' } } });
  return NextResponse.json({ document: updated });
}
