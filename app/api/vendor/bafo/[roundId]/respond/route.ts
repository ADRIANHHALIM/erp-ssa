import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireVendorSession } from '@/lib/auth';

const schema = z.object({ action: z.enum(['ACCEPT_TARGET', 'SUBMIT_COUNTER', 'DECLINE']), revisedPrices: z.array(z.object({ boqItemId: z.string().uuid(), unitPrice: z.number().positive() })).optional(), paymentTerms: z.string().max(100).optional(), leadTimeDays: z.number().int().positive().max(365).optional(), clarification: z.string().max(3000).optional() });

export async function POST(request: NextRequest, { params }: { params: Promise<{ roundId: string }> }) {
  const auth = await requireVendorSession();
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid BAFO response', issues: parsed.error.flatten() }, { status: 400 });
  const { roundId } = await params;
  const round = await prisma.negotiationRound.findFirst({
    where: { id: roundId, messages: { some: { supplierId: auth.session.supplierId } } },
    include: { inquiry: { include: { submissions: { where: { supplierId: auth.session.supplierId }, include: { lines: true } } } } },
  });
  if (!round) return NextResponse.json({ error: 'BAFO round not found' }, { status: 404 });
  if (round.deadline.getTime() < Date.now()) return NextResponse.json({ error: 'BAFO response deadline has passed' }, { status: 409 });
  const bid = round.inquiry.submissions[0];
  if (!bid || bid.tbeStatus !== 'PASSED') return NextResponse.json({ error: 'Only TBE-passed invited vendors may respond' }, { status: 403 });
  if (round.mode === 'RANK_ONLY_BAFO' && await prisma.vendorBidSubmission.count({ where: { inquiryId: round.inquiryId, tbeStatus: 'PASSED' } }) < 3) return NextResponse.json({ error: 'Rank-only BAFO requires at least three TBE-passed vendors' }, { status: 409 });
  if (parsed.data.action === 'SUBMIT_COUNTER' && !parsed.data.revisedPrices?.length) return NextResponse.json({ error: 'Revised prices are required for a counter-offer' }, { status: 400 });
  if (parsed.data.revisedPrices?.some((line) => !bid.lines.some((existing) => existing.boqItemId === line.boqItemId))) return NextResponse.json({ error: 'A revised price references an item outside this vendor bid' }, { status: 400 });
  const result = await prisma.$transaction(async (tx) => {
    const response = await tx.vendorBafoResponse.upsert({ where: { roundId_supplierId: { roundId, supplierId: auth.session.supplierId } }, create: { roundId, supplierId: auth.session.supplierId, response: parsed.data.action, revisedPrices: parsed.data.revisedPrices ?? undefined, paymentTerms: parsed.data.paymentTerms ?? null, leadTimeDays: parsed.data.leadTimeDays ?? null }, update: { response: parsed.data.action, revisedPrices: parsed.data.revisedPrices ?? undefined, paymentTerms: parsed.data.paymentTerms ?? null, leadTimeDays: parsed.data.leadTimeDays ?? null } });
    if (parsed.data.clarification?.trim()) await tx.negotiationMessage.create({ data: { roundId, supplierId: auth.session.supplierId, body: parsed.data.clarification.trim() } });
    await tx.auditLog.create({ data: { actorId: auth.session.sub, actorRole: 'VENDOR', action: 'VENDOR_BAFO_RESPONDED', entityType: 'NegotiationRound', entityId: roundId, metadata: { inquiryId: round.inquiryId, response: parsed.data.action, timezone: 'Asia/Jakarta' } } });
    return response;
  });
  return NextResponse.json({ response: { action: result.response, createdAt: result.createdAt.toISOString() } }, { status: 201 });
}
