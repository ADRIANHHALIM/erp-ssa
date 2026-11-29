import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { dispatchOutboxById } from '@/lib/webhook';

const dispatchSchema = z.object({
  outboxId: z.string().uuid().optional(),
});

export async function POST(request: NextRequest) {
  const auth = await requireApiSession(['HR_ADMIN', 'DIRECTOR', 'ESTIMATOR', 'PROCUREMENT']);
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json().catch(() => ({}));
  const parsed = dispatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid dispatch request' }, { status: 400 });
  }

  if (parsed.data.outboxId) {
    const result = await dispatchOutboxById(parsed.data.outboxId);
    return NextResponse.json({ results: [result] });
  }

  const pending = await prisma.webhookOutbox.findMany({
    where: { status: { in: ['PENDING', 'FAILED'] } },
    orderBy: { createdAt: 'asc' },
    take: 20,
    select: { id: true },
  });

  const results = [];
  for (const row of pending) {
    results.push(await dispatchOutboxById(row.id));
  }

  return NextResponse.json({ results });
}
