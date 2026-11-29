import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const reviewSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(['HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const body = await request.json();
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid review decision' }, { status: 400 });
  }

  const leave = await prisma.leaveRequest.findUnique({ where: { id } });
  if (!leave) {
    return NextResponse.json({ error: 'Leave request not found' }, { status: 404 });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.leaveRequest.update({
      where: { id: leave.id },
      data: {
        status: parsed.data.decision,
        reviewedById: auth.session.sub,
      },
    });

    await tx.auditLog.create({
      data: {
        projectId: leave.projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'LEAVE_REVIEWED',
        entityType: 'LeaveRequest',
        entityId: leave.id,
        metadata: { decision: parsed.data.decision },
      },
    });

    return res;
  });

  return NextResponse.json({ leave: updated });
}
