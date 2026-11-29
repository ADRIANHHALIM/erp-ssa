import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { enqueueOutboxEvent, dispatchOutboxById } from '@/lib/webhook';

const createLeaveSchema = z.object({
  employeeId: z.string().uuid().optional(),
  projectId: z.string().uuid(),
  leaveType: z.enum(['ANNUAL', 'SICK', 'PERMIT_TO_WORK']),
  startDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid startDate'),
  endDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid endDate'),
  reason: z.string().min(3).max(500),
});

export async function GET(request: NextRequest) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('projectId');

  const leaves = await prisma.leaveRequest.findMany({
    where: projectId ? { projectId } : undefined,
    orderBy: { startDate: 'desc' },
    include: {
      employee: { select: { id: true, nik: true, fullName: true, jobTitle: true } },
      project: { select: { id: true, code: true, name: true } },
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
      { error: 'Invalid leave payload', details: parsed.error.format() },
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
    prisma.employee.findUnique({ where: { id: targetEmployeeId } }),
    prisma.project.findUnique({ where: { id: parsed.data.projectId } }),
    prisma.employee.count({ where: { assignedProjectId: parsed.data.projectId } }),
  ]);

  if (!employee || !project) {
    return NextResponse.json({ error: 'Employee or Project not found' }, { status: 404 });
  }

  const idempotencyKey = `leave-sub-${employee.id}-${randomUUID()}`;

  const { leave, outboxId } = await prisma.$transaction(async (tx) => {
    const createdLeave = await tx.leaveRequest.create({
      data: {
        employeeId: employee.id,
        projectId: project.id,
        leaveType: parsed.data.leaveType,
        startDate: new Date(parsed.data.startDate),
        endDate: new Date(parsed.data.endDate),
        reason: parsed.data.reason,
        status: 'PENDING',
      },
      include: {
        employee: { select: { id: true, nik: true, fullName: true, jobTitle: true } },
        project: { select: { id: true, code: true, name: true } },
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
        metadata: { outboxId: outbox.id, leaveType: parsed.data.leaveType },
      },
    });

    return { leave: createdLeave, outboxId: outbox.id };
  });

  // Non-blocking attempt to dispatch immediately to n8n
  dispatchOutboxById(outboxId).catch(() => {});

  return NextResponse.json({ leave, outboxId }, { status: 201 });
}
