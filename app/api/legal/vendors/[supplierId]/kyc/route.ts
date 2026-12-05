import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const schema = z.object({ kycStatus: z.enum(['VERIFIED', 'SUSPENDED', 'BLACKLISTED']), notes: z.string().max(4000).optional() });
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ supplierId: string }> }) {
  const auth = await requireApiSession(['LEGAL']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid KYC decision' }, { status: 400 });
  const { supplierId } = await params;
  const supplier = await prisma.supplier.update({ where: { id: supplierId }, data: { kycStatus: parsed.data.kycStatus, kycReviewedBy: auth.session.sub, kycReviewedAt: new Date(), kycReviewNotes: parsed.data.notes ?? null }, select: { id: true, code: true, name: true, kycStatus: true, kycReviewedAt: true } }).catch(() => null);
  if (!supplier) return NextResponse.json({ error: 'Supplier not found' }, { status: 404 });
  await prisma.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: 'VENDOR_KYC_REVIEWED', entityType: 'Supplier', entityId: supplier.id, metadata: { kycStatus: supplier.kycStatus, notes: parsed.data.notes ?? null, timezone: 'Asia/Jakarta' } } });
  return NextResponse.json({ supplier });
}
