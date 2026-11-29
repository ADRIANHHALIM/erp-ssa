import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const createSupplierSchema = z.object({
  code: z.string().min(3).max(60).trim().toUpperCase(),
  name: z.string().min(2).max(255).trim(),
  category: z.string().min(2).max(100).trim(),
  npwp: z.string().max(50).optional(),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().max(30).optional(),
  paymentTerms: z.string().max(100).optional(),
  rating: z.number().min(1).max(5).optional(),
});

export async function GET() {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const suppliers = await prisma.supplier.findMany({
    orderBy: { code: 'asc' },
  });

  return NextResponse.json({
    suppliers: suppliers.map((s) => ({
      ...s,
      rating: Number(s.rating),
    })),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiSession(['PROCUREMENT', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = createSupplierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid supplier payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const existing = await prisma.supplier.findUnique({ where: { code: data.code } });
  if (existing) {
    return NextResponse.json({ error: `Supplier code ${data.code} already exists.` }, { status: 409 });
  }

  const supplier = await prisma.supplier.create({
    data: {
      code: data.code,
      name: data.name,
      category: data.category,
      npwp: data.npwp || null,
      email: data.email || null,
      phone: data.phone || null,
      paymentTerms: data.paymentTerms || 'NET 30',
      rating: data.rating ?? 4.5,
    },
  });

  return NextResponse.json(
    { supplier: { ...supplier, rating: Number(supplier.rating) } },
    { status: 201 }
  );
}
