import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';

export const callbackSchema = z.object({
  idempotencyKey: z.string().min(4).max(120),
  outboxId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional().nullable(),
  agentName: z.string().min(2).max(100),
  actionType: z.string().min(2).max(100),
  summary: z.string().min(2).max(2000),
  recommendation: z.record(z.string(), z.unknown()),
  requiresHumanApproval: z.boolean(),
  domainUpdate: z
    .object({
      type: z.enum(['LEAVE_RECOMMENDATION', 'PAYSLIP_DISPATCHED', 'BOQ_FLAG']),
      entityId: z.string().uuid(),
      value: z.string().max(500),
    })
    .optional(),
});

export type N8nCallbackPayload = z.infer<typeof callbackSchema>;

export async function processVerifiedCallback(data: N8nCallbackPayload): Promise<{
  deduplicated: boolean;
  taskId?: string;
}> {
  const existingCallback = await prisma.auditLog.findFirst({
    where: {
      action: 'N8N_CALLBACK_RECEIVED',
      entityId: data.idempotencyKey,
    },
  });

  if (existingCallback) {
    return { deduplicated: true };
  }

  const result = await prisma.$transaction(async (tx) => {
    const task = await tx.aiApprovalTask.create({
      data: {
        outboxId: data.outboxId ?? null,
        projectId: data.projectId ?? null,
        agentName: data.agentName,
        actionType: data.actionType,
        summary: data.summary,
        recommendation: data.recommendation as Prisma.InputJsonValue,
        status: data.requiresHumanApproval ? 'AWAITING_REVIEW' : 'APPROVED',
      },
    });

    if (data.domainUpdate) {
      const { type, entityId, value } = data.domainUpdate;
      if (type === 'LEAVE_RECOMMENDATION') {
        await tx.leaveRequest.update({
          where: { id: entityId },
          data: { aiRecommendation: value },
        });
      } else if (type === 'PAYSLIP_DISPATCHED') {
        await tx.payslip.update({
          where: { id: entityId },
          data: {
            dispatchStatus: 'SENT',
            dispatchedAt: new Date(),
            ...(value && value.startsWith('/') ? { pdfUrl: value } : {}),
          },
        });
      } else if (type === 'BOQ_FLAG') {
        const item = await tx.boqItem.update({
          where: { id: entityId },
          data: { aiFlag: value },
        });
        await tx.boqHeader.update({
          where: { id: item.boqHeaderId },
          data: { status: 'AI_AUDITED' },
        });
      }
    }

    await tx.auditLog.create({
      data: {
        projectId: data.projectId ?? null,
        actorRole: 'N8N_AGENT',
        action: 'N8N_CALLBACK_RECEIVED',
        entityType: 'AiApprovalTask',
        entityId: data.idempotencyKey,
        metadata: {
          taskId: task.id,
          agentName: data.agentName,
          actionType: data.actionType,
          requiresHumanApproval: data.requiresHumanApproval,
        },
      },
    });

    return task;
  });

  return { deduplicated: false, taskId: result.id };
}
