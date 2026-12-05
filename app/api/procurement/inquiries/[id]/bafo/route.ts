import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
const schema = z.object({ deadlineWibIso: z.string().datetime(), mode: z.enum(['BLIND_COUNTER_OFFER', 'RANK_ONLY_BAFO']).optional(), instructions: z.array(z.object({ supplierId: z.string().uuid(), message: z.string().min(1).max(2000), targetPriceIdr: z.number().positive().optional() })).min(1) });
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['PROCUREMENT', 'HR_ADMIN', 'DIRECTOR']);
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const rounds = await prisma.negotiationRound.findMany({ where: { inquiryId: id }, include: { messages: { select: { id: true, supplierId: true, body: true, createdAt: true } } }, orderBy: { roundNumber: 'asc' } });
  return NextResponse.json({ rounds });
}
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['PROCUREMENT']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid BAFO round payload' }, { status: 400 });
  const { id } = await params;
  const inquiry = await prisma.tenderInquiry.findUnique({ where: { id }, include: { submissions: { include: { supplier: { select: { name: true } }, lines: true } } } });
  if (!inquiry) return NextResponse.json({ error: 'Inquiry not found' }, { status: 404 });
  if (inquiry.closingAt > new Date() || inquiry.submissions.some((bid) => bid.isSealed)) return NextResponse.json({ error: 'BAFO requires a closed, unsealed inquiry.' }, { status: 409 });
  const eligible = inquiry.submissions.filter((bid) => bid.tbeStatus === 'PASSED');
  const mode = parsed.data.mode ?? inquiry.negotiationMode;
  if (mode === 'RANK_ONLY_BAFO' && (eligible.length < 3 || new Set(parsed.data.instructions.map((instruction) => instruction.supplierId)).size < 3)) return NextResponse.json({ error: 'Rank-only BAFO requires at least three distinct TBE-passed vendors.' }, { status: 400 });
  if (parsed.data.instructions.some((item) => !eligible.some((bid) => bid.supplierId === item.supplierId))) return NextResponse.json({ error: 'Only TBE-passed vendors may be invited to BAFO.' }, { status: 400 });
  const previousRound = await prisma.negotiationRound.findFirst({ where: { inquiryId: id }, orderBy: { roundNumber: 'desc' }, select: { roundNumber: true } });
  const roundNumber = (previousRound?.roundNumber ?? 0) + 1;
  const ordered = eligible.map((bid) => ({ supplierId: bid.supplierId, total: bid.lines.reduce((sum, line) => sum + Number(line.unitPrice ?? 0) * Number(line.vendorQty ?? 0), 0) })).sort((a, b) => a.total - b.total);
  const round = await prisma.$transaction(async (tx) => {
    const created = await tx.negotiationRound.create({ data: { inquiryId: id, roundNumber, mode, deadline: new Date(parsed.data.deadlineWibIso) } });
    await tx.negotiationMessage.createMany({ data: parsed.data.instructions.map((instruction) => {
      const rank = ordered.findIndex((bid) => bid.supplierId === instruction.supplierId) + 1;
      const body = mode === 'RANK_ONLY_BAFO' ? JSON.stringify({ instruction: instruction.message, anonymousRank: '#' + rank + ' of ' + eligible.length }) : JSON.stringify({ instruction: instruction.message, targetPriceIdr: instruction.targetPriceIdr });
      return { roundId: created.id, supplierId: instruction.supplierId, body };
    }) });
    await tx.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: 'BAFO_ROUND_OPENED', entityType: 'NegotiationRound', entityId: created.id, metadata: { inquiryId: id, roundNumber, mode, inviteCount: parsed.data.instructions.length, deadline: parsed.data.deadlineWibIso, timezone: 'Asia/Jakarta' } } });
    return tx.negotiationRound.findUnique({ where: { id: created.id }, include: { messages: true } });
  });
  return NextResponse.json({ round, vendorPayloads: round?.messages.map((message) => ({ supplierId: message.supplierId, body: message.body })) }, { status: 201 });
}
