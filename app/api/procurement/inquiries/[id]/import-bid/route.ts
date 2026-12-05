import { NextRequest, NextResponse } from 'next/server';
import { requireApiSession } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { buildCategorizedKey, putObject } from '@/lib/storage';
import { parseVendorBid, type ColumnMapping } from '@/lib/excel-bid-parser';
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['PROCUREMENT', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params, form = await request.formData();
  const file = form.get('file'), supplierId = String(form.get('supplierId') ?? '');
  if (!(file instanceof File) || !supplierId) return NextResponse.json({ error: 'file and supplierId are required' }, { status: 400 });
  if (file.size > 25 * 1024 * 1024) return NextResponse.json({ error: 'File exceeds 25 MB' }, { status: 413 });
  const [inquiry, supplier] = await Promise.all([prisma.tenderInquiry.findUnique({ where: { id } }), prisma.supplier.findUnique({ where: { id: supplierId } })]);
  if (!inquiry || !supplier) return NextResponse.json({ error: 'Inquiry or supplier not found' }, { status: 404 });
  const formMapping = form.get('mapping');
  let parsed;
  try { parsed = parseVendorBid(Buffer.from(await file.arrayBuffer()), formMapping ? JSON.parse(String(formMapping)) as ColumnMapping : undefined); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not parse vendor file' }, { status: 400 }); }
  const boq = await prisma.boqHeader.findUnique({ where: { id: inquiry.boqVersionId }, include: { items: { include: { catalog: true } } } });
  if (!boq) return NextResponse.json({ error: 'Inquiry BoQ version not found' }, { status: 404 });
  const matchItem = (row: typeof parsed.rows[number], index: number) => {
    const byCode = row.itemCode ? boq.items.find((item) => item.catalog?.code.toLowerCase() === row.itemCode.toLowerCase()) : undefined;
    if (byCode) return byCode;
    const desc = row.description.toLowerCase().replace(/[^a-z0-9]+/g, '');
    const byDescription = desc ? boq.items.find((item) => item.itemName.toLowerCase().replace(/[^a-z0-9]+/g, '') === desc) : undefined;
    if (byDescription) return byDescription;
    const lineNo = row.rowIndex - (parsed.headerRowIndex + 1);
    return boq.items.find((item) => item.lineNo === lineNo) ?? (index < boq.items.length ? boq.items[index] : undefined);
  };
  const mapped = parsed.rows.map((row, index) => ({ row, item: matchItem(row, index) })).filter((entry) => entry.item);
  if (!mapped.length) return NextResponse.json({ error: 'No uploaded rows matched the inquiry BoQ items' }, { status: 400 });
  const extension = file.name.split('.').pop()?.toLowerCase() || 'xlsx';
  const key = buildCategorizedKey('vendor-bids', id, supplierId + '-' + Date.now() + '.' + extension);
  await putObject({ key, body: Buffer.from(await file.arrayBuffer()), contentType: file.type || 'application/octet-stream' });
  const taxMode = form.get('taxMode') === 'INCLUDE_PPN' ? 'INCLUDE_PPN' : 'EXCLUDE_PPN';
  const sourceMode = form.get('sourceMode') === 'ON_BEHALF' ? 'ON_BEHALF' : 'EXCEL_UPLOAD';
  const submission = await prisma.$transaction(async (tx) => {
    const current = await tx.vendorBidSubmission.findUnique({ where: { inquiryId_supplierId: { inquiryId: id, supplierId } } });
    if (current) await tx.vendorBidLine.deleteMany({ where: { submissionId: current.id } });
    const bid = current
      ? await tx.vendorBidSubmission.update({ where: { id: current.id }, data: { sourceMode, fileKey: key, taxMode, paymentTerms: String(form.get('paymentTerms') ?? '') || null, leadTimeDays: Number(form.get('leadTimeDays')) || null, submittedAt: new Date(), lines: { create: mapped.map(({ row, item }) => ({ boqItemId: item!.id, unitPrice: row.unitPrice, vendorQty: row.qty, vendorUnit: row.unit || null, isNoQuote: row.isNoQuote, formulaErrorFlag: row.formulaErrorFlag, brandSpec: row.brandSpec || null })) } } })
      : await tx.vendorBidSubmission.create({ data: { inquiryId: id, supplierId, sourceMode, fileKey: key, taxMode, paymentTerms: String(form.get('paymentTerms') ?? '') || null, leadTimeDays: Number(form.get('leadTimeDays')) || null, lines: { create: mapped.map(({ row, item }) => ({ boqItemId: item!.id, unitPrice: row.unitPrice, vendorQty: row.qty, vendorUnit: row.unit || null, isNoQuote: row.isNoQuote, formulaErrorFlag: row.formulaErrorFlag, brandSpec: row.brandSpec || null })) } } });
    await tx.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: 'VENDOR_BID_SUBMITTED', entityType: 'VendorBidSubmission', entityId: bid.id, metadata: { inquiryId: id, supplierId, matchedRows: mapped.length, fileKey: key, timezone: 'Asia/Jakarta' } } });
    return bid;
  });
  return NextResponse.json({ submission, matchedRowCount: mapped.length, unmatchedRowCount: parsed.rows.length - mapped.length }, { status: 201 });
}
