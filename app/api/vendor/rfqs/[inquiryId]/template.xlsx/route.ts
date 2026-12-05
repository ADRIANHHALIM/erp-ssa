import * as XLSX from 'xlsx';
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireVendorSession } from '@/lib/auth';

export async function GET(_request: Request, { params }: { params: Promise<{ inquiryId: string }> }) {
  const auth = await requireVendorSession();
  if (auth.errorResponse) return auth.errorResponse;
  const { inquiryId } = await params;
  const invite = await prisma.vendorRfqInvite.findFirst({ where: { inquiryId, supplierId: auth.session.supplierId }, include: { inquiry: true } });
  if (!invite) return NextResponse.json({ error: 'RFQ not found' }, { status: 404 });
  const boq = await prisma.boqHeader.findUnique({ where: { id: invite.inquiry.boqVersionId }, include: { items: { include: { catalog: { select: { code: true } } }, orderBy: { lineNo: 'asc' } } } });
  if (!boq) return NextResponse.json({ error: 'RFQ item list not found' }, { status: 404 });
  const sheet = XLSX.utils.aoa_to_sheet([['Item Code', 'Description', 'Unit', 'Qty', 'Unit Price', 'Brand / Spec', 'Notes'], ...boq.items.map((item) => [item.catalog?.code ?? item.id, item.itemName, item.unit, Number(item.quantity), '', '', ''])]);
  sheet['!protect'] = { password: '', selectLockedCells: true, selectUnlockedCells: true } as never;
  sheet['!autofilter'] = { ref: `A1:G${boq.items.length + 1}` };
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Vendor Bid');
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return new NextResponse(new Uint8Array(buffer), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${invite.inquiry.code}-vendor-bid.xlsx"`, 'Cache-Control': 'no-store' } });
}
