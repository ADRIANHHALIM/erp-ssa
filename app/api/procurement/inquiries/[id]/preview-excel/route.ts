import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { parseVendorBid, type ColumnMapping } from '@/lib/excel-bid-parser';
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['PROCUREMENT', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const form = await request.formData();
  const file = form.get('file'), supplierId = String(form.get('supplierId') ?? '');
  if (!(file instanceof File) || !supplierId) return NextResponse.json({ error: 'file and supplierId are required' }, { status: 400 });
  if (file.size > 25 * 1024 * 1024) return NextResponse.json({ error: 'File exceeds 25 MB' }, { status: 413 });
  const inquiry = await prisma.tenderInquiry.findUnique({ where: { id }, select: { id: true } });
  if (!inquiry) return NextResponse.json({ error: 'Inquiry not found' }, { status: 404 });
  const profile = await prisma.vendorColumnProfile.findFirst({ where: { supplierId }, orderBy: { updatedAt: 'desc' } });
  try {
    const mapping = form.get('mapping');
    const parsed = parseVendorBid(Buffer.from(await file.arrayBuffer()), (mapping ? JSON.parse(String(mapping)) : profile?.mappings) as ColumnMapping | undefined);
    return NextResponse.json({ ...parsed, profileId: profile?.id ?? null, supplierId, previewRows: parsed.rows.slice(0, 100) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not parse vendor file' }, { status: 400 });
  }
}
