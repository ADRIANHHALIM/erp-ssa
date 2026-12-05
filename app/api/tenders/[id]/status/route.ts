import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
const schema = z.object({ status: z.enum(['TENDER_OPEN', 'INQUIRY_SENT', 'SEALED_BIDDING', 'TBE_CBE_BAFO', 'BID_SUBMITTED', 'AWARDED_ACTIVE', 'LOST']) });
const transitions: Record<string, string[]> = { TENDER_OPEN: ['INQUIRY_SENT'], INQUIRY_SENT: ['SEALED_BIDDING', 'BID_SUBMITTED'], SEALED_BIDDING: ['TBE_CBE_BAFO'], TBE_CBE_BAFO: ['BID_SUBMITTED'], BID_SUBMITTED: ['AWARDED_ACTIVE', 'LOST'] };
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['ESTIMATOR', 'DIRECTOR', 'PROCUREMENT']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  const { id } = await params;
  const current = await prisma.tenderPackage.findUnique({ where: { id } });
  if (!current) return NextResponse.json({ error: 'Tender not found' }, { status: 404 });
  if (!transitions[current.status]?.includes(parsed.data.status)) return NextResponse.json({ error: 'Invalid lifecycle transition' }, { status: 409 });
  const tender = await prisma.$transaction(async (tx) => {
    const updated = await tx.tenderPackage.update({ where: { id }, data: { status: parsed.data.status } });
    await tx.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: 'TENDER_STAGE_CHANGED', entityType: 'TenderPackage', entityId: id, metadata: { from: current.status, to: updated.status, timezone: 'Asia/Jakarta' } } });
    return updated;
  });
  return NextResponse.json({ tender });
}
