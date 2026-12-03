import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET() {
  if (process.env.NODE_ENV === 'production' && process.env.ENABLE_DEMO_ACCOUNTS === 'false') {
    return NextResponse.json({ error: 'Demo directory disabled' }, { status: 403 });
  }

  const users = await prisma.user.findMany({
    where: { isActive: true },
    orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
    select: {
      email: true,
      fullName: true,
      role: true,
      employee: {
        select: {
          nik: true,
          division: true,
          jobTitle: true,
          assignedProject: { select: { code: true } },
        },
      },
    },
  });

  return NextResponse.json({
    accounts: users.map((u) => ({
      email: u.email,
      fullName: u.fullName,
      role: u.role,
      nik: u.employee?.nik ?? '-',
      division: u.employee?.division ?? '-',
      jobTitle: u.employee?.jobTitle ?? '-',
      projectCode: u.employee?.assignedProject?.code ?? 'HQ-JKT',
    })),
  });
}
