import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const createSchema = z.object({
  code: z.string().min(3).max(60), projectId: z.string().uuid(), title: z.string().min(3),
  clientName: z.string().min(2), submissionDeadline: z.string().datetime(),
});
export async function GET() {
  const auth = await requireApiSession(['ESTIMATOR', 'DIRECTOR', 'PROCUREMENT', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;
  const tenders = await prisma.tenderPackage.findMany({
    include: { project: { select: { code: true, name: true } }, inquiries: { select: { id: true, code: true, status: true, closingAt: true } } },
    orderBy: { submissionDeadline: 'asc' },
  });
  return NextResponse.json({ tenders });
}
export async function POST(request: NextRequest) {
  const auth = await requireApiSession(['ESTIMATOR', 'DIRECTOR']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = createSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid tender payload' }, { status: 400 });
  const tender = await prisma.tenderPackage.create({ data: { ...parsed.data, submissionDeadline: new Date(parsed.data.submissionDeadline), createdById: auth.session.sub } });
  return NextResponse.json({ tender }, { status: 201 });
}
