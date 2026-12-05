import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { formatWibDate } from '@/lib/worldTime';
export async function GET(request: NextRequest) {
  const auth = await requireApiSession(['ESTIMATOR', 'PROCUREMENT', 'DIRECTOR']);
  if (auth.errorResponse) return auth.errorResponse;
  const q = request.nextUrl.searchParams.get('q')?.trim() ?? '';
  const region = request.nextUrl.searchParams.get('region') ?? undefined;
  if (!q) return NextResponse.json({ error: 'q is required' }, { status: 400 });
  const records = await prisma.historicalUnitPrice.findMany({ where: { regionCode: region, OR: [{ itemCode: { contains: q, mode: 'insensitive' } }, { description: { contains: q, mode: 'insensitive' } }] }, include: { supplier: { select: { name: true } } }, orderBy: { recordedAt: 'desc' }, take: 250 });
  const prices = records.map((record) => Number(record.unitPrice)).sort((a, b) => a - b);
  const median = prices.length ? prices.length % 2 ? prices[(prices.length - 1) / 2] : (prices[prices.length / 2 - 1] + prices[prices.length / 2]) / 2 : null;
  return NextResponse.json({ lowest: records.length ? { ...records.reduce((a, b) => Number(a.unitPrice) < Number(b.unitPrice) ? a : b), unitPrice: Math.min(...prices) } : null, median, latest: records[0] ? { ...records[0], unitPrice: Number(records[0].unitPrice), recordedDateWib: formatWibDate(records[0].recordedAt) } : null, records: records.map(({ unitPrice, recordedAt, supplier, ...record }) => ({ ...record, unitPrice: Number(unitPrice), supplierName: supplier?.name ?? null, recordedDateWib: formatWibDate(recordedAt) })) });
}
