import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession, signAttendanceEmbedToken } from '@/lib/auth';

const embedTokenSchema = z.object({
  projectId: z.string().uuid(),
  employeeId: z.string().uuid().optional(),
});

export async function POST(request: NextRequest) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = embedTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid projectId is required' }, { status: 400 });
  }

  const project = await prisma.project.findUnique({
    where: { id: parsed.data.projectId },
  });
  if (!project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 });
  }

  let employee = null;
  let isDemoImpersonation = false;

  if (parsed.data.employeeId && auth.session.role === 'HR_ADMIN') {
    employee = await prisma.employee.findUnique({
      where: { id: parsed.data.employeeId },
    });
    isDemoImpersonation = true;
  }

  if (!employee) {
    employee = await prisma.employee.findUnique({
      where: { userId: auth.session.sub },
    });
  }

  // Allow non-worker/HR evaluators without a linked employee to demo as Agus Pratama
  if (!employee) {
    employee =
      (await prisma.employee.findUnique({ where: { nik: 'SSA-2024-089' } })) ??
      (await prisma.employee.findFirst({ orderBy: { nik: 'asc' } }));
    isDemoImpersonation = true;
  }

  if (!employee) {
    return NextResponse.json({ error: 'No employee profile available' }, { status: 404 });
  }

  const contextPayload = {
    sub: auth.session.sub,
    employeeId: employee.id,
    employeeNik: employee.nik,
    fullName: employee.fullName,
    role: auth.session.role,
    projectId: project.id,
    projectCode: project.code,
    projectName: project.name,
    geofence: {
      lat: Number(project.siteLat),
      lng: Number(project.siteLng),
      radiusM: project.geofenceRadiusM,
    },
    hseCertName: employee.hseCertName,
    hseCertExpiry: employee.hseCertExpiry ? employee.hseCertExpiry.toISOString() : null,
    isDemoImpersonation,
  };

  const token = await signAttendanceEmbedToken(contextPayload);

  return NextResponse.json({
    token,
    context: contextPayload,
  });
}
