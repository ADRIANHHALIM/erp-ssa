import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireVendorSession } from '@/lib/auth';
import { buildCategorizedKey, putObject } from '@/lib/storage';
import { parseVendorBid } from '@/lib/excel-bid-parser';

const bodySchema = z.object({ lines: z.array(z.object({ boqItemId: z.string().uuid(), unitPrice: z.number().positive(), brandSpec: z.string().max(2000).optional(), notes: z.string().max(2000).optional() })).min(1), taxMode: z.enum(['EXCLUDE_PPN', 'INCLUDE_PPN']).default('EXCLUDE_PPN'), paymentTerms: z.string().max(100).optional(), leadTimeDays: z.number().int().positive().max(365).optional() });
const MAX_FILE_SIZE = 25 * 1024 * 1024;

export async function POST(request: NextRequest, { params }: { params: Promise<{ inquiryId: string }> }) {
  const auth = await requireVendorSession();
  if (auth.errorResponse) return auth.errorResponse;
  const { inquiryId } = await params;
  const invite = await prisma.vendorRfqInvite.findFirst({ where: { inquiryId, supplierId: auth.session.supplierId }, include: { inquiry: true } });
  if (!invite) return NextResponse.json({ error: 'RFQ not found' }, { status: 404 });
  if (Date.now() > invite.inquiry.closingAt.getTime() || invite.inquiry.status === 'CLOSED') return NextResponse.json({ error: 'Bid submission deadline has passed' }, { status: 409 });
  const boq = await prisma.boqHeader.findUnique({ where: { id: invite.inquiry.boqVersionId }, include: { items: { include: { catalog: { select: { code: true } } } } } });
  if (!boq) return NextResponse.json({ error: 'RFQ item list not found' }, { status: 404 });
  const contentType = request.headers.get('content-type') ?? '';
  let lines: z.infer<typeof bodySchema>['lines'] = [];
  let taxMode: 'EXCLUDE_PPN' | 'INCLUDE_PPN' = 'EXCLUDE_PPN';
  let paymentTerms: string | undefined;
  let leadTimeDays: number | undefined;
  let fileKey: string | undefined;
  let sourceMode: 'WEB' | 'EXCEL_UPLOAD' = 'WEB';
  if (contentType.includes('multipart/form-data')) {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File) || !file.size) return NextResponse.json({ error: 'Excel bid file is required' }, { status: 400 });
    if (file.size > MAX_FILE_SIZE) return NextResponse.json({ error: 'File exceeds 25 MB' }, { status: 413 });
    if (!/\.xlsx?$/i.test(file.name)) return NextResponse.json({ error: 'Upload an .xlsx file' }, { status: 400 });
    let parsed;
    try { parsed = parseVendorBid(Buffer.from(await file.arrayBuffer())); } catch { return NextResponse.json({ error: 'Unable to read bid workbook' }, { status: 400 }); }
    lines = parsed.rows.flatMap((row) => {
      const match = boq.items.find((item) => item.catalog?.code.toLowerCase() === row.itemCode.toLowerCase()) ?? boq.items.find((item) => item.itemName.toLowerCase() === row.description.toLowerCase());
      return match && row.unitPrice !== null && row.unitPrice > 0 && !row.formulaErrorFlag ? [{ boqItemId: match.id, unitPrice: row.unitPrice, brandSpec: row.brandSpec.slice(0, 2000), notes: row.notes.slice(0, 2000) }] : [];
    });
    sourceMode = 'EXCEL_UPLOAD';
    taxMode = form.get('taxMode') === 'INCLUDE_PPN' ? 'INCLUDE_PPN' : 'EXCLUDE_PPN';
    paymentTerms = String(form.get('paymentTerms') ?? '').slice(0, 100) || undefined;
    const lead = Number(form.get('leadTimeDays'));
    leadTimeDays = Number.isInteger(lead) && lead > 0 && lead <= 365 ? lead : undefined;
    const extension = file.name.toLowerCase().endsWith('.xls') ? 'xls' : 'xlsx';
    fileKey = buildCategorizedKey('vendor-bids', inquiryId, `${auth.session.supplierId}-${randomBytes(8).toString('hex')}.${extension}`);
    await putObject({ key: fileKey, body: Buffer.from(await file.arrayBuffer()), contentType: file.type || 'application/octet-stream' });
  } else {
    let raw: unknown;
    try { raw = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 }); }
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid bid payload', issues: parsed.error.flatten() }, { status: 400 });
    ({ lines, taxMode, paymentTerms, leadTimeDays } = parsed.data);
  }
  const unique = new Map(lines.map((line) => [line.boqItemId, line]));
  if (!unique.size || [...unique.keys()].some((id) => !boq.items.some((item) => item.id === id))) return NextResponse.json({ error: 'Bid items do not match the invited RFQ' }, { status: 400 });
  const bid = await prisma.$transaction(async (tx) => {
    const current = await tx.vendorBidSubmission.findUnique({ where: { inquiryId_supplierId: { inquiryId, supplierId: auth.session.supplierId } } });
    if (current) await tx.vendorBidLine.deleteMany({ where: { submissionId: current.id } });
    const data = { inquiryId, supplierId: auth.session.supplierId, sourceMode, fileKey: fileKey ?? null, isSealed: true, taxMode, paymentTerms: paymentTerms ?? null, leadTimeDays: leadTimeDays ?? null, submittedAt: new Date(), lines: { create: [...unique.values()].map((line) => ({ boqItemId: line.boqItemId, unitPrice: line.unitPrice, brandSpec: line.brandSpec || null, isNoQuote: false })) } };
    const result = current ? await tx.vendorBidSubmission.update({ where: { id: current.id }, data }) : await tx.vendorBidSubmission.create({ data });
    await tx.auditLog.create({ data: { actorId: auth.session.sub, actorRole: 'VENDOR', action: 'VENDOR_BID_SUBMITTED', entityType: 'VendorBidSubmission', entityId: result.id, metadata: { inquiryId, supplierId: auth.session.supplierId, sourceMode, itemCount: unique.size, timezone: 'Asia/Jakarta' } } });
    return result;
  });
  return NextResponse.json({ submission: { id: bid.id, isSealed: bid.isSealed, submittedAt: bid.submittedAt.toISOString(), sourceMode: bid.sourceMode } }, { status: 201 });
}
