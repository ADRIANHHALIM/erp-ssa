import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['PROCUREMENT', 'HR_ADMIN', 'ESTIMATOR', 'DIRECTOR']);
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const inquiry = await prisma.tenderInquiry.findUnique({ where: { id }, include: { tender: { include: { project: true } }, submissions: { include: { supplier: { select: { id: true, name: true, code: true } }, lines: true } } } });
  if (!inquiry) return NextResponse.json({ error: 'Inquiry not found' }, { status: 404 });
  const boq = await prisma.boqHeader.findUnique({ where: { id: inquiry.boqVersionId }, include: { items: true } });
  const invites = await prisma.vendorRfqInvite.findMany({ where: { inquiryId: id }, include: { supplier: { select: { id: true, name: true, code: true } } } });
  return NextResponse.json({ inquiry, boqItems: boq?.items ?? [], invitedSuppliers: invites.map((invite) => invite.supplier), submissionCount: inquiry.submissions.length });
}
