import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { randomBytes } from 'crypto';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const createExpenseSchema = z.object({
  category: z.enum([
    'SITE_TRANSPORT',
    'PER_DIEM',
    'OVERTIME_MEAL',
    'SAFETY_GEAR',
    'VENDOR_TRAVEL',
    'MEDICAL_REIMBURSE',
  ]),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD wajib diisi'),
  amount: z.number().positive('Nominal harus lebih dari 0').max(50_000_000),
  description: z.string().min(5, 'Deskripsi minimal 5 karakter').max(1000).trim(),
  projectId: z.string().uuid().optional().nullable(),
  receiptRef: z.string().max(100).optional().nullable(),
});

export async function GET(request: NextRequest) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get('scope');
  const statusFilter = searchParams.get('status');
  const search = searchParams.get('search')?.trim();

  const isPrivileged = auth.session.role === 'HR_ADMIN' || auth.session.role === 'DIRECTOR';
  const showAll = isPrivileged && scope === 'all';

  let employeeIdFilter: string | undefined;
  if (!showAll) {
    const emp = await prisma.employee.findUnique({
      where: { userId: auth.session.sub },
      select: { id: true },
    });
    if (!emp) {
      return NextResponse.json({ claims: [] });
    }
    employeeIdFilter = emp.id;
  }

  const claims = await prisma.expenseClaim.findMany({
    where: {
      ...(employeeIdFilter ? { employeeId: employeeIdFilter } : {}),
      ...(statusFilter && statusFilter !== 'ALL' ? { status: statusFilter } : {}),
      ...(search
        ? {
            OR: [
              { claimNumber: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
              { employee: { fullName: { contains: search, mode: 'insensitive' } } },
              { employee: { nik: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: showAll ? 120 : 60,
    include: {
      employee: { select: { id: true, nik: true, fullName: true, division: true } },
      project: { select: { id: true, code: true, name: true } },
      reviewedBy: { select: { id: true, fullName: true } },
    },
  });

  return NextResponse.json({
    claims: claims.map((c) => ({
      ...c,
      amount: Number(c.amount),
    })),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = createExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid expense claim payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const employee = await prisma.employee.findUnique({
    where: { userId: auth.session.sub },
    select: { id: true, assignedProjectId: true },
  });
  if (!employee) {
    return NextResponse.json(
      { error: 'Profil karyawan belum tertaut pada akun ini.' },
      { status: 404 }
    );
  }

  const period = parsed.data.expenseDate.slice(0, 7);
  const claimNumber = `CLM/SSA/${period.replace('-', '/')}/${randomBytes(2).toString('hex').toUpperCase()}`;

  const claim = await prisma.expenseClaim.create({
    data: {
      claimNumber,
      employeeId: employee.id,
      projectId: parsed.data.projectId ?? employee.assignedProjectId,
      category: parsed.data.category,
      period,
      expenseDate: new Date(`${parsed.data.expenseDate}T12:00:00+07:00`),
      amount: parsed.data.amount,
      description: parsed.data.description,
      receiptRef: parsed.data.receiptRef ?? null,
      status: 'PENDING',
    },
    include: {
      employee: { select: { id: true, nik: true, fullName: true, division: true } },
      project: { select: { id: true, code: true, name: true } },
    },
  });

  return NextResponse.json(
    {
      claim: {
        ...claim,
        amount: Number(claim.amount),
      },
    },
    { status: 201 }
  );
}
