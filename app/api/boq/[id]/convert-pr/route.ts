import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(['ESTIMATOR', 'PROCUREMENT', 'HR_ADMIN', 'DIRECTOR']);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const boq = await prisma.boqHeader.findUnique({
    where: { id },
    include: { project: true },
  });

  if (!boq) {
    return NextResponse.json({ error: 'BoQ not found' }, { status: 404 });
  }

  if (boq.status !== 'APPROVED') {
    return NextResponse.json(
      { error: 'BoQ must be APPROVED before converting to a Purchase Request.' },
      { status: 409 }
    );
  }

  const prCount = await prisma.purchaseRequest.count();
  const prNumber = `PR-SSA-2026-${String(prCount + 101).padStart(3, '0')}`;

  const pr = await prisma.$transaction(async (tx) => {
    const createdPr = await tx.purchaseRequest.create({
      data: {
        prNumber,
        projectId: boq.projectId,
        boqHeaderId: boq.id,
        title: `Material & Subcon PR: ${boq.title}`,
        status: 'OPEN_BIDDING',
        totalEstimate: boq.grandTotal,
      },
    });

    await tx.boqHeader.update({
      where: { id: boq.id },
      data: { status: 'CONVERTED_TO_PR' },
    });

    await tx.auditLog.create({
      data: {
        projectId: boq.projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'BOQ_CONVERTED_TO_PR',
        entityType: 'PurchaseRequest',
        entityId: createdPr.id,
        metadata: {
          prNumber: createdPr.prNumber,
          boqHeaderId: boq.id,
          totalEstimate: Number(boq.grandTotal),
        },
      },
    });

    return createdPr;
  });

  return NextResponse.json({ purchaseRequest: pr }, { status: 201 });
}
