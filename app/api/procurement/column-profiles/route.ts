import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
const schema = z.object({ supplierId: z.string().uuid(), name: z.string().min(1).max(100), mappings: z.record(z.string(), z.union([z.string(), z.number()])) });
export async function GET(request: NextRequest) {
  const auth = await requireApiSession(['PROCUREMENT', 'HR_ADMIN', 'ESTIMATOR']);
  if (auth.errorResponse) return auth.errorResponse;
  const supplierId = request.nextUrl.searchParams.get('supplierId');
  if (!supplierId) return NextResponse.json({ error: 'supplierId is required' }, { status: 400 });
  return NextResponse.json({ profiles: await prisma.vendorColumnProfile.findMany({ where: { supplierId }, orderBy: { updatedAt: 'desc' } }) });
}
export async function POST(request: NextRequest) {
  const auth = await requireApiSession(['PROCUREMENT', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid column profile' }, { status: 400 });
  const profile = await prisma.vendorColumnProfile.upsert({ where: { supplierId_name: { supplierId: parsed.data.supplierId, name: parsed.data.name } }, update: { mappings: parsed.data.mappings }, create: parsed.data });
  return NextResponse.json({ profile }, { status: 201 });
}
