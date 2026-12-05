import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession, requireVendorSession } from '@/lib/auth';
import { buildBanPdfBuffer } from '@/lib/ban-pdf';

export async function GET(_request: Request, { params }: { params: Promise<{ inquiryId: string }> }) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;
  const { inquiryId } = await params;
  if (auth.session.role === 'VENDOR') {
    const vendor = await requireVendorSession();
    if (vendor.errorResponse) return vendor.errorResponse;
    const winning = await prisma.purchaseOrder.findFirst({ where: { inquiryId, supplierId: vendor.session.supplierId, status: { not: 'DRAFT' } }, select: { supplierId: true } });
    if (!winning) return NextResponse.json({ error: 'BAN not found' }, { status: 404 });
  } else if (!['PROCUREMENT', 'DIRECTOR', 'ESTIMATOR'].includes(auth.session.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const inquiry = await prisma.tenderInquiry.findUnique({ where: { id: inquiryId }, include: { tender: { include: { project: { select: { code: true } } } }, submissions: { where: auth.session.role === 'VENDOR' ? { supplierId: auth.session.supplierId } : {}, include: { supplier: { select: { name: true } }, lines: { select: { unitPrice: true, vendorQty: true } } } }, rounds: { orderBy: { roundNumber: 'asc' }, include: { responses: { where: auth.session.role === 'VENDOR' ? { supplierId: auth.session.supplierId } : {} } } } } });
  if (!inquiry) return NextResponse.json({ error: 'BAN not found' }, { status: 404 });
  const submissions = inquiry.submissions;
  const supplierId = auth.session.role === 'VENDOR' ? auth.session.supplierId : (await prisma.purchaseOrder.findFirst({ where: { inquiryId, status: { not: 'DRAFT' } }, orderBy: { createdAt: 'desc' }, select: { supplierId: true } }))?.supplierId;
  const submission = submissions.find((bid) => bid.supplierId === supplierId);
  if (!supplierId || !submission) return NextResponse.json({ error: 'BAN is available after an award' }, { status: 404 });
  const total = submission.lines.reduce((sum, line) => sum + Number(line.unitPrice ?? 0) * Number(line.vendorQty ?? 0), 0);
  const rounds = inquiry.rounds.map((round) => ({ number: round.roundNumber, label: `Round ${round.roundNumber}`, total: Number((round.responses.find((response) => response.supplierId === supplierId)?.revisedPrices as Array<{ unitPrice: number }> | null)?.reduce((sum, line) => sum + line.unitPrice, 0) ?? total) }));
  const { buffer, digest } = buildBanPdfBuffer({ inquiryCode: inquiry.code, projectCode: inquiry.tender.project.code, supplierName: submission.supplier.name, rounds: [{ number: 0, label: 'Initial', total }, ...rounds, { number: rounds.length + 1, label: 'Final BAFO', total }], initialTotal: total, finalTotal: rounds.at(-1)?.total ?? total, paymentTerms: 'Refer to awarded purchase order', leadTimeDays: null });
  return new NextResponse(new Uint8Array(buffer), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="BAN-${inquiry.code}.pdf"`, 'X-BAN-SHA256': digest, 'Cache-Control': 'no-store' } });
}
