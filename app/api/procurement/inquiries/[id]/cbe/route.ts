import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { levelBids, type LevellingBoqItem, type LevellingSubmission, type LevellingOptions } from '@/lib/bid-levelling';
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['PROCUREMENT', 'DIRECTOR', 'HR_ADMIN', 'ESTIMATOR']);
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const inquiry = await prisma.tenderInquiry.findUnique({ where: { id }, include: { submissions: { include: { supplier: { select: { name: true } }, lines: true } } } });
  if (!inquiry) return NextResponse.json({ error: 'Inquiry not found' }, { status: 404 });
  if (inquiry.closingAt > new Date() || inquiry.submissions.some((submission) => submission.isSealed)) return NextResponse.json({ error: 'CBE is locked until closing time has passed and Procurement unseals submissions.' }, { status: 409 });
  const boq = await prisma.boqHeader.findUnique({ where: { id: inquiry.boqVersionId }, include: { items: { include: { catalog: true } } } });
  if (!boq) return NextResponse.json({ error: 'Inquiry BoQ not found' }, { status: 404 });
  const sheet = await prisma.workingBidSheet.findFirst({ where: { inquiryId: id, ownerId: auth.session.sub } });
  const options = { ...((sheet?.data ?? {}) as LevellingOptions) };
  const ppnRate = Number(request.nextUrl.searchParams.get('ppnRate'));
  if (Number.isFinite(ppnRate) && ppnRate >= 0 && ppnRate <= 100) options.ppnRate = ppnRate;
  const assignmentJson = request.nextUrl.searchParams.get('assignments');
  if (assignmentJson) {
    try { options.assignments = JSON.parse(assignmentJson) as Record<string, string>; } catch { return NextResponse.json({ error: 'Invalid assignment map' }, { status: 400 }); }
  }
  const items: LevellingBoqItem[] = boq.items.map((item) => ({ id: item.id, itemCode: item.catalog?.code, itemName: item.itemName, unit: item.unit, quantity: Number(item.quantity), unitRate: Number(item.unitRateApplied) }));
  const submissions: LevellingSubmission[] = inquiry.submissions.map((submission) => ({ id: submission.id, supplierId: submission.supplierId, supplierName: submission.supplier.name, tbeStatus: submission.tbeStatus, taxMode: submission.taxMode, lines: submission.lines.map((line) => ({ boqItemId: line.boqItemId, unitPrice: line.unitPrice === null ? null : Number(line.unitPrice), vendorQty: line.vendorQty === null ? null : Number(line.vendorQty), vendorUnit: line.vendorUnit, conversionFactor: line.conversionFactor === null ? null : Number(line.conversionFactor), isNoQuote: line.isNoQuote, formulaErrorFlag: line.formulaErrorFlag })) }));
  return NextResponse.json({ comparison: levelBids(items, submissions, options), boqItems: items, submissions: submissions.map((submission) => ({ id: submission.id, supplierId: submission.supplierId, supplierName: submission.supplierName, tbeStatus: submission.tbeStatus })) });
}
