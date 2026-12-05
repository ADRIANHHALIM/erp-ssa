import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
const schema = z.object({ data: z.record(z.string(), z.unknown()) });
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['PROCUREMENT', 'HR_ADMIN', 'ESTIMATOR']);
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const workingSheet = await prisma.workingBidSheet.findFirst({ where: { inquiryId: id, ownerId: auth.session.sub } });
  return NextResponse.json({ workingSheet });
}
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['PROCUREMENT', 'HR_ADMIN', 'ESTIMATOR']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid working sheet' }, { status: 400 });
  const { id } = await params;
  if (!(await prisma.tenderInquiry.findUnique({ where: { id }, select: { id: true } }))) return NextResponse.json({ error: 'Inquiry not found' }, { status: 404 });
  const existing = await prisma.workingBidSheet.findFirst({ where: { inquiryId: id, ownerId: auth.session.sub } });
  const data = parsed.data.data as Prisma.InputJsonValue;
  const workingSheet = existing
    ? await prisma.workingBidSheet.update({ where: { id: existing.id }, data: { data } })
    : await prisma.workingBidSheet.create({ data: { inquiryId: id, ownerId: auth.session.sub, data } });
  return NextResponse.json({ workingSheet });
}
