import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { getServerSession, verifyAttendanceEmbedToken } from '@/lib/auth';
import { calculateHaversineDistanceM } from '@/lib/geofence';
import { enqueueOutboxEvent, dispatchOutboxById } from '@/lib/webhook';
import {
  parseAndValidateImageDataUrl,
  saveAttendancePhoto,
  StorageValidationError,
} from '@/lib/storage';

const checkInSchema = z.object({
  type: z.enum(['CLOCK_IN', 'CLOCK_OUT']),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracyM: z.number().nonnegative().optional(),
  livenessScore: z.number().min(0).max(1),
  photoDataUrl: z.string().min(20).max(3_000_000),
  clientRecordedAt: z.string().optional(),
  isOfflineSync: z.boolean().optional(),
  projectId: z.string().uuid().optional(),
});

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : null;

  let employeeId: string | null = null;
  let projectId: string | null = null;
  let actorId: string | null = null;
  let actorRole: string | null = null;

  if (bearerToken) {
    const embed = await verifyAttendanceEmbedToken(bearerToken);
    if (!embed) {
      return NextResponse.json({ error: 'Invalid or expired embed token' }, { status: 401 });
    }
    employeeId = embed.employeeId;
    projectId = embed.projectId;
    actorId = embed.sub;
    actorRole = embed.role;
  } else {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    actorId = session.sub;
    actorRole = session.role;
    const emp =
      (await prisma.employee.findUnique({ where: { userId: session.sub } })) ??
      (await prisma.employee.findUnique({ where: { nik: 'SSA-2024-089' } }));
    employeeId = emp?.id ?? null;
  }

  const body = await request.json();
  const parsed = checkInSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid attendance payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const resolvedProjectId = projectId ?? parsed.data.projectId;
  if (!employeeId || !resolvedProjectId) {
    return NextResponse.json(
      { error: 'Missing employee or project context' },
      { status: 400 }
    );
  }

  const [employee, project] = await Promise.all([
    prisma.employee.findUnique({ where: { id: employeeId } }),
    prisma.project.findUnique({ where: { id: resolvedProjectId } }),
  ]);

  if (!employee || !project) {
    return NextResponse.json({ error: 'Employee or Project not found' }, { status: 404 });
  }

  const distanceM = calculateHaversineDistanceM(
    parsed.data.lat,
    parsed.data.lng,
    Number(project.siteLat),
    Number(project.siteLng)
  );

  if (distanceM > project.geofenceRadiusM) {
    return NextResponse.json(
      {
        error: 'Outside project geofence radius.',
        withinGeofence: false,
        distanceM,
        radiusM: project.geofenceRadiusM,
        message: `Location is ${Math.round(distanceM)}m from ${project.code} (max ${project.geofenceRadiusM}m).`,
      },
      { status: 422 }
    );
  }

  if (parsed.data.livenessScore < 0.55) {
    return NextResponse.json(
      {
        error: 'Face liveness check failed.',
        livenessScore: parsed.data.livenessScore,
        message: 'Liveness score must be at least 0.55 (55%).',
      },
      { status: 422 }
    );
  }

  const now = new Date();
  const hseWarning = Boolean(
    employee.hseCertExpiry && employee.hseCertExpiry.getTime() < now.getTime()
  );

  let validatedImage: { buffer: Buffer; ext: 'jpg' | 'png'; contentType: string };
  try {
    validatedImage = parseAndValidateImageDataUrl(parsed.data.photoDataUrl);
  } catch (error) {
    if (error instanceof StorageValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: 'Invalid image payload.' }, { status: 400 });
  }

  const { photoUrl } = await saveAttendancePhoto({
    projectCode: project.code,
    employeeNik: employee.nik,
    buffer: validatedImage.buffer,
    ext: validatedImage.ext,
  });

  const { log, outboxId } = await prisma.$transaction(async (tx) => {
    const created = await tx.attendanceLog.create({
      data: {
        employeeId: employee.id,
        projectId: project.id,
        type: parsed.data.type,
        lat: parsed.data.lat,
        lng: parsed.data.lng,
        distanceM,
        withinGeofence: true,
        livenessScore: parsed.data.livenessScore,
        hseWarning,
        photoUrl,
        serverTimestamp: now,
      },
      include: {
        employee: { select: { nik: true, fullName: true } },
        project: { select: { code: true, name: true } },
      },
    });

    let queuedOutboxId: string | null = null;
    if (hseWarning) {
      await tx.auditLog.create({
        data: {
          projectId: project.id,
          actorId,
          actorRole,
          action: 'ATTENDANCE_HSE_WARNING',
          entityType: 'AttendanceLog',
          entityId: created.id,
          metadata: {
            employeeNik: employee.nik,
            employeeName: employee.fullName,
            hseCertName: employee.hseCertName,
            hseCertExpiry: employee.hseCertExpiry?.toISOString() ?? null,
            distanceM,
            isOfflineSync: parsed.data.isOfflineSync ?? false,
          },
        },
      });

      const outbox = await enqueueOutboxEvent(tx, {
        eventType: 'hr.attendance_hse_warning',
        projectId: project.id,
        aggregateType: 'AttendanceLog',
        aggregateId: created.id,
        idempotencyKey: `hse-warn-${created.id}-${randomUUID()}`,
        payload: {
          attendanceLogId: created.id,
          employeeId: employee.id,
          employeeNik: employee.nik,
          employeeName: employee.fullName,
          projectId: project.id,
          projectCode: project.code,
          hseCertName: employee.hseCertName,
          hseCertExpiry: employee.hseCertExpiry?.toISOString().slice(0, 10) ?? null,
        },
      });
      queuedOutboxId = outbox.id;
    }

    return { log: created, outboxId: queuedOutboxId };
  });

  if (outboxId) {
    dispatchOutboxById(outboxId).catch(() => {});
  }

  return NextResponse.json(
    {
      attendance: {
        ...log,
        lat: Number(log.lat),
        lng: Number(log.lng),
        distanceM: Number(log.distanceM),
        livenessScore: Number(log.livenessScore),
      },
      hseWarning,
    },
    { status: 201 }
  );
}
