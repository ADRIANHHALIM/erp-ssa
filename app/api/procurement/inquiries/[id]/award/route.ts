import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { PurchaseOrder } from '@prisma/client';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { levelBids, type LevellingBoqItem, type LevellingSubmission, type LevellingOptions } from '@/lib/bid-levelling';
const schema = z.object({ awardMode: z.enum(['LUMP_SUM', 'SPLIT_AWARD']), submissionId: z.string().uuid().optional(), assignments: z.record(z.string(), z.string()).optional(), abnormalLowJustification: z.string().max(2000).optional(), acknowledgedFormulaErrorSubmissionIds: z.array(z.string().uuid()).default([]) });
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['PROCUREMENT', 'DIRECTOR']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid award request' }, { status: 400 });
  const { id } = await params;
  const inquiry = await prisma.tenderInquiry.findUnique({ where: { id }, include: { tender: { include: { project: { include: { region: true } } } }, submissions: { include: { supplier: { select: { name: true } }, lines: true } } } });
  if (!inquiry) return NextResponse.json({ error: 'Inquiry not found' }, { status: 404 });
  if (inquiry.closingAt > new Date() || inquiry.submissions.some((bid) => bid.isSealed)) return NextResponse.json({ error: 'Award is locked until bids are closed and unsealed.' }, { status: 409 });
  const boq = await prisma.boqHeader.findUnique({ where: { id: inquiry.boqVersionId }, include: { items: { include: { catalog: true } } } });
  if (!boq) return NextResponse.json({ error: 'Inquiry BoQ not found' }, { status: 404 });
  const saved = await prisma.workingBidSheet.findFirst({ where: { inquiryId: id, ownerId: auth.session.sub } });
  const options = { ...((saved?.data ?? {}) as LevellingOptions), assignments: parsed.data.assignments ?? ((saved?.data as LevellingOptions | null)?.assignments) };
  const items: LevellingBoqItem[] = boq.items.map((item) => ({ id: item.id, itemCode: item.catalog?.code, itemName: item.itemName, unit: item.unit, quantity: Number(item.quantity), unitRate: Number(item.unitRateApplied) }));
  const submissions: LevellingSubmission[] = inquiry.submissions.map((bid) => ({ id: bid.id, supplierId: bid.supplierId, supplierName: bid.supplier.name, tbeStatus: bid.tbeStatus, taxMode: bid.taxMode, lines: bid.lines.map((line) => ({ boqItemId: line.boqItemId, unitPrice: line.unitPrice === null ? null : Number(line.unitPrice), vendorQty: line.vendorQty === null ? null : Number(line.vendorQty), vendorUnit: line.vendorUnit, conversionFactor: line.conversionFactor === null ? null : Number(line.conversionFactor), isNoQuote: line.isNoQuote, formulaErrorFlag: line.formulaErrorFlag })) }));
  const comparison = levelBids(items, submissions, options);
  const grouped = new Map<string, { supplierName: string; records: { item: LevellingBoqItem; unitPrice: number; lineTotal: number; submissionId: string; isAbnormallyLow: boolean; formulaErrorFlag: boolean }[] }>();
  if (parsed.data.awardMode === 'LUMP_SUM') {
    if (!parsed.data.submissionId) return NextResponse.json({ error: 'submissionId is required for lump-sum award' }, { status: 400 });
    const winner = comparison.lumpSumRanking.find((bid) => bid.submission.id === parsed.data.submissionId);
    if (!winner || winner.submission.tbeStatus !== 'PASSED') return NextResponse.json({ error: 'Selected supplier is not eligible for lump-sum award' }, { status: 409 });
    if (winner.isAbnormallyLow && !parsed.data.abnormalLowJustification?.trim()) return NextResponse.json({ error: 'Abnormally low bid requires an explicit justification.' }, { status: 409 });
    const original = inquiry.submissions.find((bid) => bid.id === winner.submission.id)!;
    if (original.lines.some((line) => line.formulaErrorFlag) && !parsed.data.acknowledgedFormulaErrorSubmissionIds.includes(original.id)) return NextResponse.json({ error: 'Formula errors must be explicitly acknowledged before award.' }, { status: 409 });
    grouped.set(original.supplierId, { supplierName: winner.submission.supplierName, records: winner.lines.filter((line) => line.unitPrice !== null).map((line) => ({ item: items.find((item) => item.id === line.boqItemId)!, unitPrice: line.unitPrice!, lineTotal: line.lineTotal!, submissionId: original.id, isAbnormallyLow: line.isAbnormallyLow, formulaErrorFlag: line.formulaErrorFlag })) });
  } else {
    for (const line of comparison.splitAward) {
      const chosen = line.winner;
      if (!chosen) return NextResponse.json({ error: 'Every mandatory item must have an eligible supplier for split award.' }, { status: 409 });
      const source = inquiry.submissions.find((bid) => bid.supplierId === chosen.supplierId)!;
      const bidLine = source.lines.find((candidate) => candidate.boqItemId === line.boqItemId)!;
      if (bidLine.formulaErrorFlag && !parsed.data.acknowledgedFormulaErrorSubmissionIds.includes(source.id)) return NextResponse.json({ error: 'Formula errors must be explicitly acknowledged before award.' }, { status: 409 });
      if (chosen.isAbnormallyLow && !parsed.data.abnormalLowJustification?.trim()) return NextResponse.json({ error: 'Abnormally low bid requires an explicit justification.' }, { status: 409 });
      const bucket = grouped.get(chosen.supplierId) ?? { supplierName: chosen.supplierName, records: [] };
      bucket.records.push({ item: items.find((item) => item.id === line.boqItemId)!, unitPrice: chosen.unitPrice, lineTotal: chosen.lineTotal, submissionId: source.id, isAbnormallyLow: chosen.isAbnormallyLow, formulaErrorFlag: bidLine.formulaErrorFlag });
      grouped.set(chosen.supplierId, bucket);
    }
  }
  const projectId = inquiry.tender.projectId;
  const purchaseOrders = await prisma.$transaction(async (tx) => {
    const created: PurchaseOrder[] = [];
    for (const [supplierId, bucket] of grouped) {
      const amount = bucket.records.reduce((sum, item) => sum + item.lineTotal, 0);
      const poRecord = await tx.purchaseOrder.create({ data: { poNumber: 'PO-' + new Date().getFullYear() + '-' + Date.now().toString().slice(-8) + '-' + created.length, inquiryId: id, supplierId, projectId, amount, status: 'DRAFT', items: bucket.records.map((record) => ({ boqItemId: record.item.id, itemCode: record.item.itemCode, description: record.item.itemName, unit: record.item.unit, quantity: record.item.quantity, unitPrice: record.unitPrice, lineTotal: record.lineTotal })) } });
      created.push(poRecord);
      for (const record of bucket.records) await tx.historicalUnitPrice.create({ data: { itemCode: record.item.itemCode ?? record.item.id, description: record.item.itemName, unit: record.item.unit, unitPrice: record.unitPrice, supplierId, regionCode: inquiry.tender.project.region.code, recordedAt: new Date() } });
    }
    await tx.tenderInquiry.update({ where: { id }, data: { selectedAwardMode: parsed.data.awardMode, status: 'CLOSED' } });
    await tx.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: 'TENDER_AWARD_CREATED', entityType: 'TenderInquiry', entityId: id, metadata: { awardMode: parsed.data.awardMode, purchaseOrderIds: created.map((po) => po.id), purchaseOrderNumbers: created.map((po) => po.poNumber), abnormalLowJustification: parsed.data.abnormalLowJustification ?? null, decision: Array.from(grouped.entries()).map(([supplierId, group]) => ({ supplierId, items: group.records.map((record) => ({ boqItemId: record.item.id, unitPrice: record.unitPrice, isAbnormallyLow: record.isAbnormallyLow })) })), timezone: 'Asia/Jakarta' } } });
    return created;
  });
  return NextResponse.json({ purchaseOrders: purchaseOrders.map((po) => ({ id: po.id, poNumber: po.poNumber, supplierId: po.supplierId, amount: Number(po.amount), status: po.status })) }, { status: 201 });
}
