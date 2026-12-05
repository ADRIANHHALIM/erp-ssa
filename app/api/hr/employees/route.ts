import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const createEmployeeSchema = z.object({
  nik: z.string().min(3).max(50).trim().toUpperCase(),
  fullName: z.string().min(2).max(150).trim(),
  division: z.string().min(2).max(100).trim(),
  jobTitle: z.string().min(2).max(100).trim(),
  assignedProjectId: z.string().uuid().optional().nullable(),
  baseSalary: z.number().positive(),
  birthDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid birthDate'),
  hseCertName: z.string().max(150).optional(),
  hseCertExpiry: z.string().optional().nullable(),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().max(30).optional(),
  bankAccount: z.string().max(100).optional(),
});

function computeHseStatus(expiry: Date | null): 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'NONE' {
  if (!expiry) return 'NONE';
  const now = Date.now();
  const expMs = expiry.getTime();
  if (expMs < now) return 'EXPIRED';
  if (expMs - now <= 30 * 24 * 60 * 60 * 1000) return 'EXPIRING_SOON';
  return 'VALID';
}

export async function GET(request: NextRequest) {
  const auth = await requireApiSession(['HR_ADMIN', 'DIRECTOR']);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('projectId');

  const employees = await prisma.employee.findMany({
    where: projectId ? { assignedProjectId: projectId } : undefined,
    orderBy: { nik: 'asc' },
    include: {
      assignedProject: {
        select: { id: true, code: true, name: true },
      },
    },
  });

  return NextResponse.json({
    employees: employees.map(({ faceDescriptor, ...emp }) => ({
      ...emp,
      baseSalary: Number(emp.baseSalary),
      hseStatus: computeHseStatus(emp.hseCertExpiry),
      faceEnrolled: Array.isArray(faceDescriptor) && faceDescriptor.length >= 64,
    })),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiSession(['HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = createEmployeeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid employee payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const existing = await prisma.employee.findUnique({ where: { nik: data.nik } });
  if (existing) {
    return NextResponse.json({ error: `Employee NIK ${data.nik} already exists.` }, { status: 409 });
  }

  const employee = await prisma.employee.create({
    data: {
      nik: data.nik,
      fullName: data.fullName,
      division: data.division,
      jobTitle: data.jobTitle,
      assignedProjectId: data.assignedProjectId || null,
      baseSalary: data.baseSalary,
      birthDate: new Date(data.birthDate),
      hseCertName: data.hseCertName || null,
      hseCertExpiry: data.hseCertExpiry ? new Date(data.hseCertExpiry) : null,
      email: data.email || null,
      phone: data.phone || null,
      bankAccount: data.bankAccount || null,
    },
    include: {
      assignedProject: { select: { id: true, code: true, name: true } },
    },
  });

  return NextResponse.json(
    {
      employee: {
        ...employee,
        baseSalary: Number(employee.baseSalary),
        hseStatus: computeHseStatus(employee.hseCertExpiry),
      },
    },
    { status: 201 }
  );
}
