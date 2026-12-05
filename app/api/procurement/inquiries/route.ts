import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
const READ_ROLES = ['PROCUREMENT', 'HR_ADMIN', 'ESTIMATOR', 'DIRECTOR'] as const;
export async function GET() {
  const auth = await requireApiSession([...READ_ROLES]);
  if (auth.errorResponse) return auth.errorResponse;
  const inquiries = await prisma.tenderInquiry.findMany({ include: { tender: { include: { project: { select: { id: true, code: true, name: true } } } }, submissions: { select: { id: true, supplierId: true, tbeStatus: true, submittedAt: true } } }, orderBy: { closingAt: 'asc' } });
  return NextResponse.json({ inquiries: inquiries.map((i) => ({ ...i, submissionCount: i.submissions.length })) });
}
