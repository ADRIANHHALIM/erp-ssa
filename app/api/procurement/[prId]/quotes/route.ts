import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const createQuoteSchema = z.object({
  supplierId: z.string().uuid(),
  quotedAmount: z.number().positive(),
  leadTimeDays: z.number().int().positive().max(365),
  notes: z.string().max(500).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ prId: string }> }
) {
  const auth = await requireApiSession(['PROCUREMENT', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const { prId } = await context.params;
  const body = await request.json();
  const parsed = createQuoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid quote payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const [pr, supplier] = await Promise.all([
    prisma.purchaseRequest.findUnique({ where: { id: prId } }),
    prisma.supplier.findUnique({ where: { id: parsed.data.supplierId } }),
  ]);

  if (!pr || !supplier) {
    return NextResponse.json({ error: 'Purchase Request or Supplier not found' }, { status: 404 });
  }
  if (pr.status !== 'OPEN_BIDDING' && pr.status !== 'REJECTED') {
    return NextResponse.json(
      { error: 'Quotes can only be submitted while PR is OPEN_BIDDING or REJECTED.' },
      { status: 409 }
    );
  }

  const quote = await prisma.vendorQuote.create({
    data: {
      prId: pr.id,
      supplierId: supplier.id,
      quotedAmount: parsed.data.quotedAmount,
      leadTimeDays: parsed.data.leadTimeDays,
      notes: parsed.data.notes ?? null,
    },
    include: { supplier: true },
  });

  return NextResponse.json(
    {
      quote: {
        ...quote,
        quotedAmount: Number(quote.quotedAmount),
        supplier: { ...quote.supplier, rating: Number(quote.supplier.rating) },
      },
    },
    { status: 201 }
  );
}
