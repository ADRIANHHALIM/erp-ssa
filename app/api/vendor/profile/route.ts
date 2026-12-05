import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireVendorSession } from '@/lib/auth';

export async function GET() {
  const auth = await requireVendorSession();
  if (auth.errorResponse) return auth.errorResponse;
  const supplier = await prisma.supplier.findUnique({ where: { id: auth.session.supplierId }, select: { name: true, kycStatus: true } });
  if (!supplier) return NextResponse.json({ error: 'Supplier not found' }, { status: 404 });
  return NextResponse.json({ companyName: supplier.name, kycStatus: supplier.kycStatus });
}
