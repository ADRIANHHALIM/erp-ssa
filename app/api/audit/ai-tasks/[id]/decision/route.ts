import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const decisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  notes: z.string().max(500).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession([
    'HR_ADMIN',
    'DIRECTOR',
    'ESTIMATOR',
    'PROCUREMENT',
    'ENG_CIVIL',
    'ENG_MECHANICAL',
    'ENG_ELECTRICAL',
  ]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const body = await request.json();
  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid decision payload' }, { status: 400 });
  }

  const task = await prisma.aiApprovalTask.findUnique({ where: { id } });
  if (!task) {
    return NextResponse.json({ error: 'AI Approval Task not found' }, { status: 404 });
  }
  if (task.status !== 'AWAITING_REVIEW') {
    return NextResponse.json({ error: 'Task has already been reviewed.' }, { status: 409 });
  }

  const rec = task.recommendation as Record<string, unknown> | null;
  const leaveRequestId =
    task.actionType === 'LEAVE_COVERAGE_CHECK' && typeof rec?.leaveRequestId === 'string'
      ? rec.leaveRequestId
      : null;

  const updated = await prisma.$transaction(async (tx) => {
    const decided = await tx.aiApprovalTask.update({
      where: { id: task.id },
      data: {
        status: parsed.data.decision,
        reviewedById: auth.session.sub,
        reviewedAt: new Date(),
      },
    });

    if (leaveRequestId) {
      await tx.leaveRequest.update({
        where: { id: leaveRequestId },
        data: {
          status: parsed.data.decision,
          reviewedById: auth.session.sub,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        projectId: task.projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'AI_TASK_DECISION',
        entityType: 'AiApprovalTask',
        entityId: task.id,
        metadata: {
          decision: parsed.data.decision,
          actionType: task.actionType,
          notes: parsed.data.notes ?? null,
          leaveRequestId,
        },
      },
    });

    return decided;
  });

  return NextResponse.json({ task: updated });
}
