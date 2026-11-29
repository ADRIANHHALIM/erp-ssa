import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const awardSchema = z.object({
  quoteId: z.string().uuid(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ prId: string }> }
) {
  const auth = await requireApiSession(['PROCUREMENT', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const { prId } = await context.params;
  const body = await request.json();
  const parsed = awardSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid quoteId is required' }, { status: 400 });
  }

  const pr = await prisma.purchaseRequest.findUnique({
    where: { id: prId },
    include: {
      project: { select: { code: true, name: true } },
      vendorQuotes: { include: { supplier: true } },
    },
  });

  if (!pr) {
    return NextResponse.json({ error: 'Purchase Request not found' }, { status: 404 });
  }
  if (pr.status !== 'OPEN_BIDDING') {
    return NextResponse.json(
      { error: 'Only OPEN_BIDDING Purchase Requests can be awarded.' },
      { status: 409 }
    );
  }

  const winningQuote = pr.vendorQuotes.find((q) => q.id === parsed.data.quoteId);
  if (!winningQuote) {
    return NextResponse.json({ error: 'Quote does not belong to this PR' }, { status: 404 });
  }

  const idempotencyKey = `po-issued-${pr.id}-${winningQuote.id}-${randomUUID()}`;
  const outboxPayload = {
    prId: pr.id,
    prNumber: pr.prNumber,
    projectId: pr.projectId,
    projectCode: pr.project.code,
    supplierId: winningQuote.supplierId,
    supplierName: winningQuote.supplier.name,
    awardedAmount: Number(winningQuote.quotedAmount),
    budgetEstimate: Number(pr.totalEstimate),
    leadTimeDays: winningQuote.leadTimeDays,
    awardedBy: auth.session.fullName,
  };

  const updatedPr = await prisma.$transaction(async (tx) => {
    await tx.vendorQuote.updateMany({
      where: { prId: pr.id },
      data: { isSelected: false },
    });

    await tx.vendorQuote.update({
      where: { id: winningQuote.id },
      data: { isSelected: true },
    });

    const result = await tx.purchaseRequest.update({
      where: { id: pr.id },
      data: { status: 'PO_ISSUED' },
    });

    await tx.auditLog.create({
      data: {
        projectId: pr.projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'PO_AWARDED',
        entityType: 'PurchaseRequest',
        entityId: pr.id,
        metadata: outboxPayload,
      },
    });

    await tx.webhookOutbox.create({
      data: {
        eventType: 'procurement.po_issued',
        projectId: pr.projectId,
        aggregateType: 'PurchaseRequest',
        aggregateId: pr.id,
        idempotencyKey,
        payload: outboxPayload,
        status: 'PENDING',
      },
    });

    return result;
  });

  return NextResponse.json({ purchaseRequest: updatedPr });
}
