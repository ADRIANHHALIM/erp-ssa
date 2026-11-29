import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

export async function PATCH(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;

  if (id === 'all') {
    await prisma.notification.updateMany({
      where: {
        isRead: false,
        OR: [
          { targetUserId: auth.session.sub },
          { targetRole: auth.session.role, targetUserId: null },
        ],
      },
      data: { isRead: true },
    });
    return NextResponse.json({ updatedAll: true });
  }

  const notif = await prisma.notification.findUnique({ where: { id } });
  if (!notif) {
    return NextResponse.json({ error: 'Notification not found' }, { status: 404 });
  }

  const isRecipient =
    notif.targetUserId === auth.session.sub ||
    (notif.targetUserId === null && notif.targetRole === auth.session.role);

  if (!isRecipient) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const updated = await prisma.notification.update({
    where: { id: notif.id },
    data: { isRead: true },
  });

  return NextResponse.json({ notification: updated });
}
