import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession, SESSION_COOKIE_NAME } from '@/lib/auth';

function unauthorizedWithCookieClear(message: string): NextResponse {
  const response = NextResponse.json({ error: message }, { status: 401 });
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    path: '/',
    maxAge: 0,
    httpOnly: true,
    sameSite: 'lax',
  });
  return response;
}

export async function GET() {
  const auth = await requireApiSession();
  if (auth.errorResponse) {
    return unauthorizedWithCookieClear('Invalid or expired session');
  }

  const user = await prisma.user.findUnique({
    where: { id: auth.session.sub },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      organizationId: true,
      supplierId: true,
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
    return unauthorizedWithCookieClear('Account not found or inactive');
  }

  return NextResponse.json({ user });
}
