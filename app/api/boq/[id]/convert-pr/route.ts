import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { getWibYear } from '@/lib/worldTime';

const convertPrSchema = z
  .object({
    title: z.string().min(3).max(200).optional(),
    items: z
      .array(
        z.object({
          boqItemId: z.string().uuid(),
          requestedQty: z.number().positive(),
        })
      )
      .min(1)
      .optional(),
  })
  .optional();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(['ESTIMATOR', 'PROCUREMENT', 'HR_ADMIN', 'DIRECTOR']);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const rawBody = await request.json().catch(() => undefined);
  const parsed = convertPrSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid MTO PR conversion payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const boq = await prisma.boqHeader.findUnique({
    where: { id },
    include: {
      project: true,
      items: true,
    },
  });

  if (!boq) {
    return NextResponse.json({ error: 'BoQ not found' }, { status: 404 });
  }

  const requestedItems = parsed.data?.items;
  const isPartialMode = Boolean(requestedItems && requestedItems.length > 0);

  if (isPartialMode) {
    if (boq.status !== 'APPROVED' && boq.status !== 'CONVERTED_TO_PR') {
      return NextResponse.json(
        { error: 'BoQ must be APPROVED before converting MTO items to a Purchase Request.' },
        { status: 409 }
      );
    }
  } else if (boq.status !== 'APPROVED') {
    return NextResponse.json(
      { error: 'BoQ must be APPROVED before converting to a Purchase Request.' },
      { status: 409 }
    );
  }

  const itemById = new Map(boq.items.map((it) => [it.id, it]));
  let totalEstimate = Number(boq.grandTotal);
  const lineUpdates: Array<{ id: string; itemName: string; unit: string; requestedQty: number; lineTotal: number }> = [];

  if (isPartialMode && requestedItems) {
    totalEstimate = 0;
    for (const reqItem of requestedItems) {
      const target = itemById.get(reqItem.boqItemId);
      if (!target) {
        return NextResponse.json(
          { error: `BoQ item ${reqItem.boqItemId} does not belong to this BoQ.` },
          { status: 400 }
        );
      }
      const totalQty = Number(target.quantity);
      const alreadyProcured = Number(target.procuredQuantity);
      const remaining = Number((totalQty - alreadyProcured).toFixed(4));
      if (reqItem.requestedQty > remaining + 1e-6) {
        return NextResponse.json(
          {
            error: `Over-budget MTO request for "${target.itemName}": requested ${reqItem.requestedQty} ${target.unit}, remaining ${remaining} ${target.unit}.`,
          },
          { status: 400 }
        );
      }
      const lineTotal = Math.round(reqItem.requestedQty * Number(target.unitRateApplied));
      totalEstimate += lineTotal;
      lineUpdates.push({
        id: target.id,
        itemName: target.itemName,
        unit: target.unit,
        requestedQty: reqItem.requestedQty,
        lineTotal,
      });
    }
  }

  const prCount = await prisma.purchaseRequest.count();
  const prNumber = `PR-SSA-${getWibYear()}-${String(prCount + 101).padStart(3, '0')}`;

  const pr = await prisma.$transaction(async (tx) => {
    if (isPartialMode) {
      for (const upd of lineUpdates) {
        await tx.boqItem.update({
          where: { id: upd.id },
          data: {
            procuredQuantity: { increment: upd.requestedQty },
          },
        });
      }
    } else {
      for (const it of boq.items) {
        await tx.boqItem.update({
          where: { id: it.id },
          data: { procuredQuantity: it.quantity },
        });
      }
    }

    const createdPr = await tx.purchaseRequest.create({
      data: {
        prNumber,
        projectId: boq.projectId,
        boqHeaderId: boq.id,
        requestedById: auth.session.sub,
        title:
          parsed.data?.title?.trim() ||
          (isPartialMode
            ? `MTO PR (${lineUpdates.length} items): ${boq.title}`
            : `Material & Subcon PR: ${boq.title}`),
        status: 'OPEN_BIDDING',
        totalEstimate,
      },
    });

    if (boq.status === 'APPROVED') {
      await tx.boqHeader.update({
        where: { id: boq.id },
        data: { status: 'CONVERTED_TO_PR' },
      });
    }

    await tx.auditLog.create({
      data: {
        projectId: boq.projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: isPartialMode ? 'BOQ_PARTIAL_MTO_CONVERTED_TO_PR' : 'BOQ_CONVERTED_TO_PR',
        entityType: 'PurchaseRequest',
        entityId: createdPr.id,
        metadata: {
          prNumber: createdPr.prNumber,
          boqHeaderId: boq.id,
          totalEstimate,
          isPartialMode,
          items: lineUpdates,
        },
      },
    });

    return createdPr;
  });

  return NextResponse.json({ purchaseRequest: pr }, { status: 201 });
}
