import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(['HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const employee = await prisma.employee.findUnique({
    where: { id },
    select: { id: true, nik: true, fullName: true },
  });

  if (!employee) {
    return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.employee.update({
      where: { id },
      data: {
        faceDescriptor: Prisma.DbNull,
        faceEnrolledAt: null,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'EMPLOYEE_FACE_RESET',
        entityType: 'Employee',
        entityId: employee.id,
        metadata: {
          nik: employee.nik,
          fullName: employee.fullName,
        },
      },
    });
  });

  return NextResponse.json({ reset: true, employeeId: employee.id });
}
