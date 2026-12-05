import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
const schema = z.object({ override: z.boolean().optional(), justification: z.string().max(1000).optional() });
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['PROCUREMENT', 'DIRECTOR', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;
  const body = schema.safeParse(await request.json().catch(() => ({})));
  if (!body.success) return NextResponse.json({ error: 'Invalid unseal request' }, { status: 400 });
  const { id } = await params;
  const inquiry = await prisma.tenderInquiry.findUnique({ where: { id }, include: { submissions: true } });
  if (!inquiry) return NextResponse.json({ error: 'Inquiry not found' }, { status: 404 });
  const early = inquiry.closingAt.getTime() > Date.now();
  const overrideAllowed = ['DIRECTOR', 'HR_ADMIN'].includes(auth.session.role) && body.data.override && !!body.data.justification?.trim();
  if (early && !overrideAllowed) return NextResponse.json({ error: 'Bids remain sealed until closing time; override requires Director/Admin justification.' }, { status: 409 });
  const changed = await prisma.$transaction(async (tx) => {
    const result = await tx.vendorBidSubmission.updateMany({ where: { inquiryId: id, isSealed: true }, data: { isSealed: false } });
    await tx.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: 'VENDOR_BIDS_UNSEALED', entityType: 'TenderInquiry', entityId: id, metadata: { count: result.count, earlyOverride: early, justification: body.data.justification ?? null, timezone: 'Asia/Jakarta' } } });
    return result.count;
  });
  return NextResponse.json({ unsealedCount: changed });
}
