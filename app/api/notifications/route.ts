import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

export async function GET() {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const notifications = await prisma.notification.findMany({
    where: {
      OR: [
        { targetUserId: auth.session.sub },
        { targetRole: auth.session.role, targetUserId: null },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: 30,
    include: {
      project: { select: { code: true, name: true } },
      sender: { select: { fullName: true, role: true } },
    },
  });

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return NextResponse.json({ notifications, unreadCount });
}
