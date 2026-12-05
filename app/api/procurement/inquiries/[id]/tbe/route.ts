import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
const schema = z.object({ submissionId: z.string().uuid(), tbeStatus: z.enum(['PASSED', 'FAILED', 'PENDING']), tbeNotes: z.string().max(4000).optional() });
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['ENG_CIVIL', 'ENG_MECHANICAL', 'ENG_ELECTRICAL', 'ESTIMATOR']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid TBE decision' }, { status: 400 });
  if (parsed.data.tbeStatus === 'FAILED' && !parsed.data.tbeNotes?.trim()) return NextResponse.json({ error: 'Notes are required for failed TBE.' }, { status: 400 });
  const { id } = await params;
  const bid = await prisma.vendorBidSubmission.findFirst({ where: { id: parsed.data.submissionId, inquiryId: id } });
  if (!bid) return NextResponse.json({ error: 'Submission not found for this inquiry' }, { status: 404 });
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.vendorBidSubmission.update({ where: { id: bid.id }, data: { tbeStatus: parsed.data.tbeStatus, tbeNotes: parsed.data.tbeNotes ?? null } });
    await tx.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: 'TBE_DECISION_RECORDED', entityType: 'VendorBidSubmission', entityId: bid.id, metadata: { tbeStatus: result.tbeStatus, notes: result.tbeNotes, timezone: 'Asia/Jakarta' } } });
    return result;
  });
  return NextResponse.json({ submission: updated });
}
