import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireVendorSession } from '@/lib/auth';

export async function GET(_request: Request, { params }: { params: Promise<{ inquiryId: string }> }) {
  const auth = await requireVendorSession();
  if (auth.errorResponse) return auth.errorResponse;
  const { inquiryId } = await params;
  const invite = await prisma.vendorRfqInvite.findFirst({
    where: { inquiryId, supplierId: auth.session.supplierId },
    include: { inquiry: { include: { tender: { include: { project: { select: { code: true, name: true } } } } } } },
  });
  if (!invite) return NextResponse.json({ error: 'RFQ not found' }, { status: 404 });
  const [boq, submission] = await Promise.all([
    prisma.boqHeader.findUnique({ where: { id: invite.inquiry.boqVersionId }, include: { items: { include: { catalog: { select: { code: true } } }, orderBy: { lineNo: 'asc' } } } }),
    prisma.vendorBidSubmission.findUnique({ where: { inquiryId_supplierId: { inquiryId, supplierId: auth.session.supplierId } }, include: { lines: true } }),
  ]);
  return NextResponse.json({ inquiry: { id: invite.inquiry.id, code: invite.inquiry.code, title: invite.inquiry.title, category: invite.inquiry.category, closingAt: invite.inquiry.closingAt.toISOString(), status: invite.inquiry.status, project: invite.inquiry.tender.project }, items: (boq?.items ?? []).map((item) => ({ id: item.id, itemCode: item.catalog?.code ?? item.id, description: item.itemName, unit: item.unit, qty: Number(item.quantity) })), submission: submission ? { id: submission.id, isSealed: submission.isSealed, submittedAt: submission.submittedAt.toISOString(), lines: submission.lines.map((line) => ({ boqItemId: line.boqItemId, unitPrice: line.unitPrice === null ? null : Number(line.unitPrice), brandSpec: line.brandSpec })) } : null });
}
