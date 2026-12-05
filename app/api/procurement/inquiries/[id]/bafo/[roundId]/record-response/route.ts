import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
const schema = z.object({ supplierId: z.string().uuid(), lines: z.array(z.object({ boqItemId: z.string().uuid(), unitPrice: z.number().nonnegative(), vendorQty: z.number().positive().optional() })).min(1), notes: z.string().max(2000).optional() });
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; roundId: string }> }) {
  const auth = await requireApiSession(['PROCUREMENT']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid BAFO response' }, { status: 400 });
  const { id, roundId } = await params;
  const round = await prisma.negotiationRound.findFirst({ where: { id: roundId, inquiryId: id }, include: { messages: true } });
  if (!round || round.deadline <= new Date()) return NextResponse.json({ error: 'BAFO round not found or closed' }, { status: 404 });
  if (!round.messages.some((message) => message.supplierId === parsed.data.supplierId)) return NextResponse.json({ error: 'Supplier was not invited to this BAFO round' }, { status: 403 });
  const submission = await prisma.vendorBidSubmission.findUnique({ where: { inquiryId_supplierId: { inquiryId: id, supplierId: parsed.data.supplierId } }, include: { lines: true } });
  if (!submission || submission.tbeStatus !== 'PASSED') return NextResponse.json({ error: 'Only TBE-passed submissions may respond' }, { status: 409 });
  const prior = submission.lines.map((line) => ({ boqItemId: line.boqItemId, unitPrice: line.unitPrice === null ? null : Number(line.unitPrice), vendorQty: line.vendorQty === null ? null : Number(line.vendorQty) }));
  await prisma.$transaction(async (tx) => {
    for (const line of parsed.data.lines) {
      const existing = await tx.vendorBidLine.findFirst({ where: { submissionId: submission.id, boqItemId: line.boqItemId } });
      if (existing) await tx.vendorBidLine.update({ where: { id: existing.id }, data: { unitPrice: line.unitPrice, ...(line.vendorQty ? { vendorQty: line.vendorQty } : {}) } });
      else await tx.vendorBidLine.create({ data: { submissionId: submission.id, boqItemId: line.boqItemId, unitPrice: line.unitPrice, vendorQty: line.vendorQty ?? 1 } });
    }
    await tx.negotiationMessage.create({ data: { roundId, supplierId: parsed.data.supplierId, body: JSON.stringify({ type: 'BAFO_RESPONSE_SNAPSHOT', priorLines: prior, revisedLines: parsed.data.lines, notes: parsed.data.notes ?? null }) } });
    await tx.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: 'BAFO_RESPONSE_RECORDED', entityType: 'NegotiationRound', entityId: roundId, metadata: { supplierId: parsed.data.supplierId, savedPriorSnapshot: true, timezone: 'Asia/Jakarta' } } });
  });
  return NextResponse.json({ ok: true, priorSnapshot: prior, revisedLineCount: parsed.data.lines.length });
}
