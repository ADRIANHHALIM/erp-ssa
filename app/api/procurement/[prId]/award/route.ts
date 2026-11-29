import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const DOA_EXECUTIVE_THRESHOLD_IDR = 500_000_000;

const awardSchema = z.object({
  quoteId: z.string().uuid(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ prId: string }> }
) {
  const auth = await requireApiSession(['PROCUREMENT']);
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
      project: { select: { id: true, code: true, name: true } },
      vendorQuotes: { include: { supplier: true } },
    },
  });

  if (!pr) {
    return NextResponse.json({ error: 'Purchase Request not found' }, { status: 404 });
  }
  if (pr.status !== 'OPEN_BIDDING' && pr.status !== 'REJECTED') {
    return NextResponse.json(
      { error: 'Only OPEN_BIDDING or REJECTED Purchase Requests can be submitted for PO approval.' },
      { status: 409 }
    );
  }

  const winningQuote = pr.vendorQuotes.find((q) => q.id === parsed.data.quoteId);
  if (!winningQuote) {
    return NextResponse.json({ error: 'Quote does not belong to this PR' }, { status: 404 });
  }

  const quotedAmount = Number(winningQuote.quotedAmount);
  const approvalTier =
    quotedAmount < DOA_EXECUTIVE_THRESHOLD_IDR
      ? 'STANDARD_UNDER_500M'
      : 'EXECUTIVE_OVER_500M';

  const tierLabel =
    approvalTier === 'STANDARD_UNDER_500M'
      ? 'Standard DOA (< Rp 500 Juta — HR Admin / Director)'
      : 'Executive DOA (>= Rp 500 Juta — Director Final Approval)';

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
      data: {
        status: 'PENDING_APPROVAL',
        approvalTier,
        requestedById: auth.session.sub,
        approvedById: null,
        approvedAt: null,
        approvalNotes: null,
      },
    });

    await tx.notification.createMany({
      data: [
        {
          projectId: pr.projectId,
          targetRole: 'DIRECTOR',
          senderId: auth.session.sub,
          type: 'PO_APPROVAL_REQUIRED',
          title: `PO Approval Required: ${pr.prNumber}`,
          message: `${winningQuote.supplier.name} diajukan sebesar Rp ${Math.round(quotedAmount).toLocaleString('id-ID')} (${tierLabel}).`,
          actionUrl: '/dashboard/procurement',
        },
        {
          projectId: pr.projectId,
          targetRole: 'HR_ADMIN',
          senderId: auth.session.sub,
          type: 'PO_APPROVAL_REQUIRED',
          title: `PO Pending Review: ${pr.prNumber}`,
          message: `${winningQuote.supplier.name} sebesar Rp ${Math.round(quotedAmount).toLocaleString('id-ID')} — ${tierLabel}.`,
          actionUrl: '/dashboard/procurement',
        },
      ],
    });

    await tx.auditLog.create({
      data: {
        projectId: pr.projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'PO_SUBMITTED_FOR_DOA_APPROVAL',
        entityType: 'PurchaseRequest',
        entityId: pr.id,
        metadata: {
          prNumber: pr.prNumber,
          supplierId: winningQuote.supplierId,
          supplierName: winningQuote.supplier.name,
          quotedAmount,
          approvalTier,
        },
      },
    });

    return result;
  });

  return NextResponse.json({
    purchaseRequest: {
      ...updatedPr,
      totalEstimate: Number(updatedPr.totalEstimate),
    },
  });
}
