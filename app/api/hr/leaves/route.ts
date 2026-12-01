import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { enqueueOutboxEvent, dispatchOutboxById } from '@/lib/webhook';

const createLeaveSchema = z.object({
  employeeId: z.string().uuid().optional(),
  projectId: z.string().uuid(),
  leaveType: z.enum(['ANNUAL', 'SICK', 'PERMIT_TO_WORK', 'SITE_ASSIGNMENT', 'HSE_CLEARANCE']),
  startDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid startDate'),
  endDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid endDate'),
  reason: z.string().min(3).max(500),
  recipientEmail: z
    .string()
    .trim()
    .email('Format email tujuan tidak valid.')
    .optional()
    .or(z.literal('')),
});

export async function GET(request: NextRequest) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('projectId');

  const isPrivileged = auth.session.role === 'HR_ADMIN' || auth.session.role === 'DIRECTOR';
  let selfEmployeeId: string | null = null;
  if (!isPrivileged) {
    const emp = await prisma.employee.findUnique({
      where: { userId: auth.session.sub },
      select: { id: true },
    });
    selfEmployeeId = emp?.id ?? null;
  }

  const leaves = await prisma.leaveRequest.findMany({
    where: {
      ...(projectId ? { projectId } : {}),
      ...(!isPrivileged && selfEmployeeId ? { employeeId: selfEmployeeId } : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { startDate: 'desc' }],
    include: {
      employee: {
        select: {
          id: true,
          nik: true,
          fullName: true,
          division: true,
          jobTitle: true,
          email: true,
        },
      },
      project: { select: { id: true, code: true, name: true } },
      submittedBy: { select: { fullName: true } },
      reviewedBy: { select: { fullName: true } },
    },
  });

  return NextResponse.json({ leaves });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = createLeaveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid leave/document payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  let targetEmployeeId = parsed.data.employeeId;
  if (!targetEmployeeId || auth.session.role !== 'HR_ADMIN') {
    const linked = await prisma.employee.findUnique({
      where: { userId: auth.session.sub },
      select: { id: true },
    });
    if (linked) {
      targetEmployeeId = linked.id;
    }
  }

  if (!targetEmployeeId) {
    return NextResponse.json(
      { error: 'No employee profile linked to this user.' },
      { status: 400 }
    );
  }

  const [employee, project, activeSiteHeadcount] = await Promise.all([
    prisma.employee.findUnique({
      where: { id: targetEmployeeId },
      include: { user: { select: { email: true } } },
    }),
    prisma.project.findUnique({ where: { id: parsed.data.projectId } }),
    prisma.employee.count({ where: { assignedProjectId: parsed.data.projectId } }),
  ]);

  if (!employee || !project) {
    return NextResponse.json({ error: 'Employee or Project not found' }, { status: 404 });
  }

  const startDt = new Date(parsed.data.startDate);
  const endDt = new Date(parsed.data.endDate);
  if (endDt.getTime() < startDt.getTime()) {
    return NextResponse.json(
      { error: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' },
      { status: 400 }
    );
  }

  // Duplicate Guard: block identical PENDING submission for same employee + type + date window
  const dayStartMin = new Date(startDt.toISOString().slice(0, 10) + 'T00:00:00.000Z');
  const dayStartMax = new Date(startDt.toISOString().slice(0, 10) + 'T23:59:59.999Z');
  const dayEndMin = new Date(endDt.toISOString().slice(0, 10) + 'T00:00:00.000Z');
  const dayEndMax = new Date(endDt.toISOString().slice(0, 10) + 'T23:59:59.999Z');

  const duplicatePending = await prisma.leaveRequest.findFirst({
    where: {
      employeeId: employee.id,
      leaveType: parsed.data.leaveType,
      status: 'PENDING',
      startDate: { gte: dayStartMin, lte: dayStartMax },
      endDate: { gte: dayEndMin, lte: dayEndMax },
    },
    select: { id: true },
  });

  if (duplicatePending) {
    return NextResponse.json(
      { error: 'Pengajuan dokumen serupa pada tanggal tersebut masih berstatus PENDING.' },
      { status: 409 }
    );
  }

  const resolvedRecipientEmail =
    (parsed.data.recipientEmail && parsed.data.recipientEmail.length > 0
      ? parsed.data.recipientEmail
      : null) ??
    employee.user?.email ??
    employee.email ??
    `${employee.nik.toLowerCase()}@ptssa.co.id`;

  const idempotencyKey = `leave-sub-${employee.id}-${randomUUID()}`;

  const { leave, outboxId } = await prisma.$transaction(async (tx) => {
    const createdLeave = await tx.leaveRequest.create({
      data: {
        employeeId: employee.id,
        projectId: project.id,
        leaveType: parsed.data.leaveType,
        startDate: startDt,
        endDate: endDt,
        reason: parsed.data.reason,
        status: 'PENDING',
        recipientEmail: resolvedRecipientEmail,
        submittedById: auth.session.sub,
      },
      include: {
        employee: {
          select: {
            id: true,
            nik: true,
            fullName: true,
            division: true,
            jobTitle: true,
            email: true,
          },
        },
        project: { select: { id: true, code: true, name: true } },
        submittedBy: { select: { fullName: true } },
        reviewedBy: { select: { fullName: true } },
      },
    });

    const outbox = await enqueueOutboxEvent(tx, {
      eventType: 'hr.leave_submitted',
      projectId: project.id,
      aggregateType: 'LeaveRequest',
      aggregateId: createdLeave.id,
      idempotencyKey,
      payload: {
        leaveRequestId: createdLeave.id,
        employeeId: employee.id,
        employeeNik: employee.nik,
        employeeName: employee.fullName,
        jobTitle: employee.jobTitle,
        projectId: project.id,
        projectCode: project.code,
        leaveType: parsed.data.leaveType,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        reason: parsed.data.reason,
        recipientEmail: resolvedRecipientEmail,
        activeSiteHeadcount,
      },
    });

    await tx.auditLog.create({
      data: {
        projectId: project.id,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'LEAVE_SUBMITTED',
        entityType: 'LeaveRequest',
        entityId: createdLeave.id,
        metadata: {
          outboxId: outbox.id,
          leaveType: parsed.data.leaveType,
          recipientEmail: resolvedRecipientEmail,
        },
      },
    });

    return { leave: createdLeave, outboxId: outbox.id };
  });

  dispatchOutboxById(outboxId).catch(() => {});

  return NextResponse.json({ leave, outboxId }, { status: 201 });
}
