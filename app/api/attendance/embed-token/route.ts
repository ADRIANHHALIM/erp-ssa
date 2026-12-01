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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }
  const parsed = embedTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid projectId is required' }, { status: 400 });
  }

  try {
    const project = await prisma.project.findUnique({
      where: { id: parsed.data.projectId },
    });
    if (!project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    if (parsed.data.employeeId && auth.session.role !== 'HR_ADMIN') {
      return NextResponse.json(
        { error: 'Forbidden: hanya HR Admin yang dapat mengganti profil karyawan.' },
        { status: 403 }
      );
    }

    let employee = null;
    let isDemoImpersonation = false;

    if (parsed.data.employeeId && auth.session.role === 'HR_ADMIN') {
      employee = await prisma.employee.findUnique({
        where: { id: parsed.data.employeeId },
      });
      isDemoImpersonation = employee !== null && employee.userId !== auth.session.sub;
    }

    if (!employee) {
      employee = await prisma.employee.findUnique({
        where: { userId: auth.session.sub },
      });
    }

    if (!employee) {
      return NextResponse.json(
        { error: 'Profil karyawan belum tertaut pada akun ini.' },
        { status: 404 }
      );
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
  } catch (err) {
    console.error('[embed-token] Failed to generate attendance embed token:', err);
    return NextResponse.json(
      { error: 'Gagal menyiapkan sesi absensi. Silakan coba lagi.' },
      { status: 500 }
    );
  }
}
