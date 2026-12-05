import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireVendorSession } from '@/lib/auth';

export async function GET() {
  const auth = await requireVendorSession();
  if (auth.errorResponse) return auth.errorResponse;
  const invites = await prisma.vendorRfqInvite.findMany({
    where: { supplierId: auth.session.supplierId },
    include: { inquiry: { include: {
      tender: { include: { project: { select: { code: true, name: true } } } },
      submissions: { where: { supplierId: auth.session.supplierId }, select: { id: true, isSealed: true, submittedAt: true } },
    } } },
  });
  return NextResponse.json({ rfqs: invites.map(({ inquiry }) => ({ id: inquiry.id, code: inquiry.code, title: inquiry.title, category: inquiry.category, status: inquiry.status, closingAt: inquiry.closingAt.toISOString(), project: inquiry.tender.project, submission: inquiry.submissions[0] ?? null })) });
}
