import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

export async function GET() {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const user = await prisma.user.findUnique({
    where: { id: auth.session.sub },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      organizationId: true,
      isActive: true,
      organization: {
        select: { code: true, name: true },
      },
      employee: {
        select: {
          id: true,
          nik: true,
          division: true,
          jobTitle: true,
          assignedProjectId: true,
        },
      },
    },
  });

  if (!user || !user.isActive) {
    return NextResponse.json({ error: 'Account not found or inactive' }, { status: 401 });
  }

  return NextResponse.json({ user });
}
