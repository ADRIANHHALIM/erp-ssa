import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireVendorSession } from '@/lib/auth';

export async function GET() {
  const auth = await requireVendorSession();
  if (auth.errorResponse) return auth.errorResponse;
  const rounds = await prisma.negotiationRound.findMany({ include: { messages: { where: { supplierId: auth.session.supplierId }, select: { id: true, body: true, createdAt: true } }, inquiry: { include: { submissions: { where: { supplierId: auth.session.supplierId }, include: { lines: true } } } }, responses: { where: { supplierId: auth.session.supplierId } } }, orderBy: [{ deadline: 'desc' }, { roundNumber: 'desc' }] });
  const visible = await Promise.all(rounds.flatMap(async (round) => {
    const submission = round.inquiry.submissions[0];
    if (!submission) return [];
    const message = round.messages[0];
    let instruction: Record<string, unknown> = {};
    try { instruction = message ? JSON.parse(message.body) as Record<string, unknown> : {}; } catch { instruction = {}; }
    if (round.mode === 'RANK_ONLY_BAFO') {
      const eligibleCount = await prisma.vendorBidSubmission.count({ where: { inquiryId: round.inquiryId, tbeStatus: 'PASSED' } });
      if (eligibleCount < 3 || submission.tbeStatus !== 'PASSED') return [];
      const eligible = await prisma.vendorBidSubmission.findMany({ where: { inquiryId: round.inquiryId, tbeStatus: 'PASSED' }, include: { lines: { select: { unitPrice: true, vendorQty: true } } } });
      const ordered = eligible.map((bid) => ({ supplierId: bid.supplierId, total: bid.lines.reduce((sum, line) => sum + Number(line.unitPrice ?? 0) * Number(line.vendorQty ?? 0), 0) })).sort((a, b) => a.total - b.total);
      const index = ordered.findIndex((bid) => bid.supplierId === auth.session.supplierId);
      if (index < 0) return [];
      return [{ id: round.id, inquiryId: round.inquiryId, roundNumber: round.roundNumber, mode: round.mode, deadline: round.deadline.toISOString(), status: round.deadline.getTime() < Date.now() ? 'CLOSED' : 'ACTIVE', anonymousRank: `Peringkat #${index + 1} dari ${eligibleCount} peserta`, messages: round.messages.map((item) => ({ id: item.id, body: item.body, createdAt: item.createdAt.toISOString() })), response: round.responses[0]?.response ?? null }];
    }
    return [{ id: round.id, inquiryId: round.inquiryId, roundNumber: round.roundNumber, mode: round.mode, deadline: round.deadline.toISOString(), status: round.deadline.getTime() < Date.now() ? 'CLOSED' : 'ACTIVE', targetPrices: instruction.targetPriceIdr ? [{ amountIdr: instruction.targetPriceIdr }] : [], ownLines: submission.lines.map((line) => ({ boqItemId: line.boqItemId, unitPrice: line.unitPrice === null ? null : Number(line.unitPrice) })), messages: round.messages.map((item) => ({ id: item.id, body: item.body, createdAt: item.createdAt.toISOString() })), response: round.responses[0]?.response ?? null }];
  }));
  return NextResponse.json({ rounds: visible.flat() });
}
