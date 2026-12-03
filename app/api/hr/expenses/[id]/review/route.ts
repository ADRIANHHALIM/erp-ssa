import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const reviewExpenseSchema = z.object({
  decision: z.enum(['APPROVED', 'PAID', 'REJECTED']),
  reviewNotes: z.string().max(500).optional().nullable(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(['HR_ADMIN', 'DIRECTOR']);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const body = await request.json();
  const parsed = reviewExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid expense review payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const existing = await prisma.expenseClaim.findUnique({
    where: { id },
    include: {
      employee: {
        select: {
          id: true,
          userId: true,
          nik: true,
          user: { select: { role: true } },
        },
      },
    },
  });

  if (!existing) {
    return NextResponse.json({ error: 'Expense claim not found' }, { status: 404 });
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const claim = await tx.expenseClaim.update({
      where: { id },
      data: {
        status: parsed.data.decision,
        reviewedById: auth.session.sub,
        reviewedAt: now,
        reviewNotes: parsed.data.reviewNotes ?? null,
        paidAt: parsed.data.decision === 'PAID' ? now : existing.paidAt,
      },
      include: {
        employee: { select: { id: true, nik: true, fullName: true, division: true } },
        project: { select: { id: true, code: true, name: true } },
        reviewedBy: { select: { id: true, fullName: true } },
      },
    });

    await tx.auditLog.create({
      data: {
        projectId: claim.projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: `EXPENSE_CLAIM_${parsed.data.decision}`,
        entityType: 'ExpenseClaim',
        entityId: claim.id,
        metadata: {
          claimNumber: claim.claimNumber,
          employeeNik: existing.employee.nik,
          amount: Number(claim.amount),
          reviewNotes: claim.reviewNotes,
        },
      },
    });

    if (existing.employee.userId) {
      await tx.notification.create({
        data: {
          projectId: claim.projectId,
          targetRole: existing.employee.user?.role ?? 'WORKER',
          targetUserId: existing.employee.userId,
          senderId: auth.session.sub,
          type: 'HR_DOCUMENT_DECISION',
          title: `Klaim Reimburse ${parsed.data.decision}`,
          message: `Klaim ${claim.claimNumber} (${claim.category}) telah berstatus ${parsed.data.decision}.`,
          actionUrl: '/dashboard/finance',
        },
      });
    }

    return claim;
  });

  return NextResponse.json({
    claim: {
      ...updated,
      amount: Number(updated.amount),
    },
  });
}
