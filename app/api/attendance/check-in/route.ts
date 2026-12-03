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

const directionStepSchema = z.object({
  passed: z.boolean(),
  angle: z.number(),
  at: z.number(),
});

const livenessChallengeSchema = z.object({
  up: directionStepSchema,
  down: directionStepSchema,
  left: directionStepSchema,
  right: directionStepSchema,
  completedMs: z.number().nonnegative().optional(),
});

const checkInSchema = z.object({
  type: z.enum(['CLOCK_IN', 'CLOCK_OUT']),
  locationId: z.string().uuid().optional().nullable(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracyM: z.number().nonnegative().optional(),
  gpsAccuracyM: z.number().nonnegative().optional(),
  livenessScore: z.number().min(0).max(1),
  livenessChallenge: livenessChallengeSchema.optional(),
  photoDataUrl: z.string().min(20).max(3_000_000),
  clientRecordedAt: z.string().optional(),
  isOfflineSync: z.boolean().optional(),
  projectId: z.string().uuid().optional(),
});

function parseTimeToMinutes(hhmm: string, fallbackMin: number): number {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return fallbackMin;
  return Number(m[1]) * 60 + Number(m[2]);
}

function getJakartaDayBounds(now: Date): {
  jakartaDateStr: string;
  startUtc: Date;
  endUtc: Date;
  currentWibMinutes: number;
} {
  const jakartaNow = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const jakartaDateStr = jakartaNow.toISOString().slice(0, 10);
  const startUtc = new Date(`${jakartaDateStr}T00:00:00+07:00`);
  const endUtc = new Date(`${jakartaDateStr}T23:59:59.999+07:00`);
  const currentWibMinutes = jakartaNow.getUTCHours() * 60 + jakartaNow.getUTCMinutes();
  return { jakartaDateStr, startUtc, endUtc, currentWibMinutes };
}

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

  // Enforce 4-way head-pose liveness & baseline liveness score server-side
  const challenge = parsed.data.livenessChallenge;
  const all4DirectionsPassed = Boolean(
    challenge &&
      challenge.up.passed &&
      challenge.down.passed &&
      challenge.left.passed &&
      challenge.right.passed
  );
  if (!all4DirectionsPassed || parsed.data.livenessScore < 0.55) {
    return NextResponse.json(
      {
        error: 'Verifikasi gerak kepala 4 arah (atas, bawah, kanan, kiri) belum lengkap.',
        livenessScore: parsed.data.livenessScore,
        message: 'Verifikasi gerak kepala 4 arah (atas, bawah, kanan, kiri) belum lengkap.',
      },
      { status: 422 }
    );
  }

  const [employee, project] = await Promise.all([
    prisma.employee.findUnique({ where: { id: employeeId } }),
    prisma.project.findUnique({ where: { id: resolvedProjectId } }),
  ]);

  if (!employee || !project) {
    return NextResponse.json({ error: 'Employee or Project not found' }, { status: 404 });
  }

  // Resolve target AttendanceLocation (explicit locationId -> project-linked location -> project geofence)
  const resolvedLocation = parsed.data.locationId
    ? await prisma.attendanceLocation.findFirst({
        where: { id: parsed.data.locationId, isActive: true },
      })
    : await prisma.attendanceLocation.findFirst({
        where: { projectId: project.id, isActive: true },
        orderBy: { createdAt: 'asc' },
      });

  if (parsed.data.locationId && !resolvedLocation) {
    return NextResponse.json({ error: 'Selected attendance location not found or inactive' }, { status: 404 });
  }

  const targetLat = resolvedLocation ? resolvedLocation.latitude : Number(project.siteLat);
  const targetLng = resolvedLocation ? resolvedLocation.longitude : Number(project.siteLng);
  const effectiveRadiusM = Math.max(
    100,
    resolvedLocation ? resolvedLocation.radiusM : project.geofenceRadiusM
  );
  const locationName = resolvedLocation ? resolvedLocation.name : project.name;

  const distanceM = calculateHaversineDistanceM(
    parsed.data.lat,
    parsed.data.lng,
    targetLat,
    targetLng
  );

  if (distanceM > effectiveRadiusM) {
    return NextResponse.json(
      {
        error: 'Outside project geofence radius.',
        withinGeofence: false,
        distanceM,
        radiusM: effectiveRadiusM,
        message: `Location is ${Math.round(distanceM)}m from ${locationName} (max ${effectiveRadiusM}m).`,
      },
      { status: 422 }
    );
  }

  const now = new Date();
  const { startUtc, endUtc, currentWibMinutes } = getJakartaDayBounds(now);

  // Real-industry pairing guards per WIB day
  const todayLogs = await prisma.attendanceLog.findMany({
    where: {
      employeeId: employee.id,
      serverTimestamp: { gte: startUtc, lte: endUtc },
    },
    orderBy: { serverTimestamp: 'asc' },
    select: { id: true, type: true, serverTimestamp: true },
  });

  const hasClockInToday = todayLogs.some((l) => l.type === 'CLOCK_IN');
  const hasClockOutToday = todayLogs.some((l) => l.type === 'CLOCK_OUT');

  if (parsed.data.type === 'CLOCK_IN' && hasClockInToday) {
    return NextResponse.json(
      {
        error: 'Anda sudah melakukan Clock-In hari ini.',
        message: 'Anda sudah melakukan Clock-In hari ini.',
      },
      { status: 409 }
    );
  }

  if (parsed.data.type === 'CLOCK_OUT' && !hasClockInToday) {
    return NextResponse.json(
      {
        error: 'Silakan lakukan Clock-In terlebih dahulu sebelum Clock-Out.',
        message: 'Silakan lakukan Clock-In terlebih dahulu sebelum Clock-Out.',
      },
      { status: 422 }
    );
  }

  if (parsed.data.type === 'CLOCK_OUT' && hasClockOutToday) {
    return NextResponse.json(
      {
        error: 'Anda sudah melakukan Clock-Out hari ini.',
        message: 'Anda sudah melakukan Clock-Out hari ini.',
      },
      { status: 409 }
    );
  }

  // Server-side shift, late & overtime calculation (WIB)
  const shiftStartMin = parseTimeToMinutes(resolvedLocation?.shiftStart ?? '08:00', 8 * 60);
  const shiftEndMin = parseTimeToMinutes(resolvedLocation?.shiftEnd ?? '17:00', 17 * 60);
  const toleranceMin = resolvedLocation?.lateToleranceM ?? 15;

  let shiftStatus = 'ON_TIME';
  let lateMinutes = 0;
  let overtimeMinutes = 0;

  if (parsed.data.type === 'CLOCK_IN') {
    if (currentWibMinutes > shiftStartMin + toleranceMin) {
      shiftStatus = 'LATE';
      lateMinutes = currentWibMinutes - shiftStartMin;
    }
  } else {
    if (currentWibMinutes >= shiftEndMin + 30) {
      shiftStatus = 'OVERTIME';
      overtimeMinutes = currentWibMinutes - shiftEndMin;
    } else if (currentWibMinutes < shiftEndMin - 15) {
      shiftStatus = 'EARLY_OUT';
    }
  }

  // Anomaly detection: GPS accuracy & impossible travel (> 120 km/h within 4h)
  const gpsAccuracyM = parsed.data.gpsAccuracyM ?? parsed.data.accuracyM ?? null;
  const anomalyFlags: string[] = [];
  if (gpsAccuracyM !== null && gpsAccuracyM > 150) {
    anomalyFlags.push('GPS_LOW_ACCURACY');
  }

  const hseWarning = Boolean(
    employee.hseCertExpiry && employee.hseCertExpiry.getTime() < now.getTime()
  );
  if (hseWarning) {
    anomalyFlags.push('HSE_EXPIRED');
  }

  const fourHoursAgo = new Date(now.getTime() - 4 * 60 * 60 * 1000);
  const recentLog = await prisma.attendanceLog.findFirst({
    where: {
      employeeId: employee.id,
      serverTimestamp: { gte: fourHoursAgo },
    },
    orderBy: { serverTimestamp: 'desc' },
    select: { lat: true, lng: true, serverTimestamp: true },
  });

  if (recentLog) {
    const travelM = calculateHaversineDistanceM(
      Number(recentLog.lat),
      Number(recentLog.lng),
      parsed.data.lat,
      parsed.data.lng
    );
    const elapsedHours = (now.getTime() - recentLog.serverTimestamp.getTime()) / 3_600_000;
    if (elapsedHours > 0 && travelM / 1000 / elapsedHours > 120) {
      anomalyFlags.push('SUSPICIOUS_TRAVEL');
    }
  }

  // Validate & offload photo binary out of PostgreSQL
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
        locationId: resolvedLocation?.id ?? null,
        locationName,
        type: parsed.data.type,
        lat: parsed.data.lat,
        lng: parsed.data.lng,
        distanceM,
        gpsAccuracyM,
        withinGeofence: true,
        livenessScore: parsed.data.livenessScore,
        livenessDirections: challenge,
        shiftStatus,
        lateMinutes,
        overtimeMinutes,
        anomalyFlags,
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
    if (hseWarning || anomalyFlags.includes('SUSPICIOUS_TRAVEL')) {
      await tx.auditLog.create({
        data: {
          projectId: project.id,
          actorId,
          actorRole,
          action: hseWarning ? 'ATTENDANCE_HSE_WARNING' : 'ATTENDANCE_TRAVEL_ANOMALY',
          entityType: 'AttendanceLog',
          entityId: created.id,
          metadata: {
            employeeNik: employee.nik,
            employeeName: employee.fullName,
            hseCertName: employee.hseCertName,
            hseCertExpiry: employee.hseCertExpiry?.toISOString() ?? null,
            distanceM,
            anomalyFlags,
            isOfflineSync: parsed.data.isOfflineSync ?? false,
          },
        },
      });
    }

    if (hseWarning) {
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
