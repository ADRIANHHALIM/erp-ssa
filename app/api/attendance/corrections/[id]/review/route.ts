import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { publishAttendanceEvent } from '@/lib/attendanceEvents';
import { formatWibDate, getWibParts } from '@/lib/worldTime';

const reviewSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reviewNotes: z.string().max(500).optional().nullable(),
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
    return NextResponse.json(
      { error: 'Invalid review payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const existing = await prisma.attendanceCorrection.findUnique({
    where: { id },
    include: {
      employee: {
        select: {
          id: true,
          userId: true,
          nik: true,
          fullName: true,
          user: { select: { role: true } },
        },
      },
    },
  });

  if (!existing) {
    return NextResponse.json({ error: 'Correction request not found' }, { status: 404 });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const corr = await tx.attendanceCorrection.update({
      where: { id },
      data: {
        status: parsed.data.decision,
        reviewedById: auth.session.sub,
        reviewedAt: new Date(),
        reviewNotes: parsed.data.reviewNotes ?? null,
      },
      include: {
        employee: { select: { id: true, nik: true, fullName: true, division: true } },
        project: { select: { id: true, code: true, name: true } },
        location: { select: { id: true, code: true, name: true } },
        reviewedBy: { select: { id: true, fullName: true } },
      },
    });

    await tx.auditLog.create({
      data: {
        projectId: corr.projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: `ATTENDANCE_CORRECTION_${parsed.data.decision}`,
        entityType: 'AttendanceCorrection',
        entityId: corr.id,
        metadata: {
          employeeNik: existing.employee.nik,
          correctionType: corr.correctionType,
          requestedOvertimeMinutes: corr.requestedOvertimeMinutes,
          reviewNotes: corr.reviewNotes,
        },
      },
    });

    if (existing.employee.userId) {
      await tx.notification.create({
        data: {
          projectId: corr.projectId,
          targetRole: existing.employee.user?.role ?? 'WORKER',
          targetUserId: existing.employee.userId,
          senderId: auth.session.sub,
          type: 'HR_DOCUMENT_DECISION',
          title: `Koreksi Absensi ${parsed.data.decision}`,
          message: `Pengajuan ${corr.correctionType} tanggal ${formatWibDate(corr.workDate)} telah ${parsed.data.decision === 'APPROVED' ? 'disetujui' : 'ditolak'} oleh HR Admin.`,
          actionUrl: '/dashboard/absence',
        },
      });
    }

    return corr;
  });

  if (parsed.data.decision === 'APPROVED') {
    publishAttendanceEvent({
      type: 'CORRECTION_APPROVED',
      wibDate: getWibParts(updated.workDate).isoDate,
      employeeId: updated.employee.id,
      employeeName: updated.employee.fullName,
      projectId: updated.projectId,
      timestampIso: new Date().toISOString(),
    });
  }

  return NextResponse.json({ correction: updated });
}
