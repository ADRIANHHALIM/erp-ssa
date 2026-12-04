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
import {
  consumeChallengeNonce,
  cosineSimilarity,
  roundDescriptor,
} from '@/lib/livenessNonceStore';
import { publishAttendanceEvent } from '@/lib/attendanceEvents';
import { CLOCK_DRIFT_THRESHOLD_MS, getWibParts } from '@/lib/worldTime';

const directionStepSchema = z.object({
  passed: z.boolean(),
  angle: z.number(),
  at: z.number(),
});

const livenessChallengeSchema = z.object({
  sequence: z.array(z.enum(['UP', 'DOWN', 'LEFT', 'RIGHT'])).length(4).optional(),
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
  challengeNonce: z.string().max(128).optional(),
  faceDescriptor: z.array(z.number()).min(64).max(1024).optional(),
  deviceFingerprint: z.string().max(128).optional(),
  photoDataUrl: z.string().min(20).max(3_000_000),
  clientRecordedAt: z.string().optional(),
  clientTimestampMs: z.number().optional(),
  isOfflineSync: z.boolean().optional(),
  projectId: z.string().uuid().optional(),
});

function parseTimeToMinutes(hhmm: string, fallbackMin: number): number {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return fallbackMin;
  return Number(m[1]) * 60 + Number(m[2]);
}

function getJakartaClockMinutes(now: Date): number {
  const p = getWibParts(now);
  return p.hour * 60 + p.minute;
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
  let expectedSequence: Array<'UP' | 'DOWN' | 'LEFT' | 'RIGHT'> | null = null;
  let expectedNonce: string | null = null;

  if (bearerToken) {
    const embed = await verifyAttendanceEmbedToken(bearerToken);
    if (!embed) {
      return NextResponse.json({ error: 'Invalid or expired embed token' }, { status: 401 });
    }
    employeeId = embed.employeeId;
    projectId = embed.projectId;
    actorId = embed.sub;
    actorRole = embed.role;
    expectedSequence = embed.livenessSequence ?? null;
    expectedNonce = embed.challengeNonce ?? null;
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

  // Enforce 4-way head-pose liveness & baseline liveness score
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

  // Enforce server-randomized sequence & one-time challengeNonce when token specifies them
  if (expectedSequence && challenge?.sequence) {
    const seqMatches =
      challenge.sequence.length === expectedSequence.length &&
      challenge.sequence.every((dir, idx) => dir === expectedSequence![idx]);
    if (!seqMatches) {
      return NextResponse.json(
        {
          error: 'Urutan verifikasi kepala 4 arah tidak sesuai tantangan server.',
          message: 'Urutan verifikasi kepala 4 arah tidak sesuai tantangan server.',
        },
        { status: 422 }
      );
    }
  } else if (expectedSequence && !challenge?.sequence) {
    return NextResponse.json(
      {
        error: 'Sequence verifikasi liveness wajib disertakan.',
        message: 'Sequence verifikasi liveness wajib disertakan.',
      },
      { status: 422 }
    );
  }

  if (expectedNonce) {
    if (!parsed.data.challengeNonce || parsed.data.challengeNonce !== expectedNonce) {
      return NextResponse.json(
        {
          error: 'Challenge nonce tidak valid atau tidak cocok dengan token.',
          message: 'Challenge nonce tidak valid atau tidak cocok dengan token.',
        },
        { status: 422 }
      );
    }
    if (!consumeChallengeNonce(expectedNonce)) {
      return NextResponse.json(
        {
          error: 'Challenge nonce sudah pernah digunakan (replay ditolak).',
          message: 'Challenge nonce sudah pernah digunakan (replay ditolak).',
        },
        { status: 422 }
      );
    }
  }

  const [employee, project] = await Promise.all([
    prisma.employee.findUnique({ where: { id: employeeId } }),
    prisma.project.findUnique({ where: { id: resolvedProjectId } }),
  ]);

  if (!employee || !project) {
    return NextResponse.json({ error: 'Employee or Project not found' }, { status: 404 });
  }

  // Resolve target AttendanceLocation
  const resolvedLocation = parsed.data.locationId
    ? await prisma.attendanceLocation.findFirst({
        where: { id: parsed.data.locationId, isActive: true },
      })
    : await prisma.attendanceLocation.findFirst({
        where: { projectId: project.id, isActive: true },
        orderBy: { createdAt: 'asc' },
      });

  if (parsed.data.locationId && !resolvedLocation) {
    return NextResponse.json(
      { error: 'Selected attendance location not found or inactive' },
      { status: 404 }
    );
  }

  const now = new Date();
  const hseWarning = Boolean(
    employee.hseCertExpiry && employee.hseCertExpiry.getTime() < now.getTime()
  );

  // Enforce location HSE Gate Policy (BLOCK_CHECK_IN for high-risk sites)
  if (resolvedLocation?.hseGatePolicy === 'BLOCK_CHECK_IN' && hseWarning) {
    return NextResponse.json(
      {
        error: 'Akses site diblokir kebijakan K3: Sertifikat HSE Anda kedaluwarsa.',
        message: 'Akses site diblokir kebijakan K3: Sertifikat HSE Anda kedaluwarsa.',
        hseWarning: true,
      },
      { status: 422 }
    );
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

  // 1:1 Face Enrollment & Cosine Similarity Verification
  const threshold = Number(process.env.FACE_MATCH_THRESHOLD ?? '0.68');
  let faceMatchStatus: string = 'NO_DESCRIPTOR';
  let faceSimilarity: number | null = null;
  let descriptorToEnroll: number[] | null = null;

  if (parsed.data.faceDescriptor && parsed.data.faceDescriptor.length >= 64) {
    const incomingVec = roundDescriptor(parsed.data.faceDescriptor);
    const storedVec = Array.isArray(employee.faceDescriptor)
      ? (employee.faceDescriptor as number[])
      : null;

    if (!storedVec || storedVec.length < 64) {
      descriptorToEnroll = incomingVec;
      faceMatchStatus = 'ENROLLED_FIRST_TIME';
      faceSimilarity = 1;
    } else {
      const sim = cosineSimilarity(incomingVec, storedVec);
      faceSimilarity = Number(sim.toFixed(4));
      if (sim < threshold) {
        return NextResponse.json(
          {
            error: `Verifikasi wajah 1:1 gagal: wajah tidak cocok dengan profil terdaftar (skor: ${Math.round(sim * 100)}%).`,
            message: `Verifikasi wajah 1:1 gagal: wajah tidak cocok dengan profil terdaftar (skor: ${Math.round(sim * 100)}%).`,
            faceSimilarity,
          },
          { status: 422 }
        );
      }
      faceMatchStatus = 'MATCHED';
    }
  }

  // Cross-Midnight Open-Session Pairing (16h CLOCK_IN guard / 18h CLOCK_OUT lookup)
  const sixteenHoursAgo = new Date(now.getTime() - 16 * 60 * 60 * 1000);
  const eighteenHoursAgo = new Date(now.getTime() - 18 * 60 * 60 * 1000);

  const recentSessionLogs = await prisma.attendanceLog.findMany({
    where: {
      employeeId: employee.id,
      serverTimestamp: { gte: eighteenHoursAgo },
    },
    orderBy: { serverTimestamp: 'desc' },
    take: 5,
    select: { id: true, type: true, serverTimestamp: true, lat: true, lng: true },
  });

  const latestLog = recentSessionLogs[0] ?? null;

  if (parsed.data.type === 'CLOCK_IN') {
    if (
      latestLog &&
      latestLog.type === 'CLOCK_IN' &&
      latestLog.serverTimestamp >= sixteenHoursAgo
    ) {
      return NextResponse.json(
        {
          error: 'Anda masih memiliki sesi Clock-In aktif yang belum di-Clock-Out.',
          message: 'Anda masih memiliki sesi Clock-In aktif yang belum di-Clock-Out.',
        },
        { status: 409 }
      );
    }
  } else {
    if (!latestLog || latestLog.type !== 'CLOCK_IN') {
      return NextResponse.json(
        {
          error: 'Tidak ditemukan sesi Clock-In aktif dalam 18 jam terakhir.',
          message: 'Tidak ditemukan sesi Clock-In aktif dalam 18 jam terakhir.',
        },
        { status: 422 }
      );
    }
  }

  // Server-side shift, late & cross-midnight overtime calculation (WIB)
  const currentWibMinutes = getJakartaClockMinutes(now);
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
  } else if (latestLog) {
    const workedMinutes = Math.round(
      (now.getTime() - latestLog.serverTimestamp.getTime()) / 60_000
    );
    const standardShiftMinutes =
      shiftEndMin >= shiftStartMin
        ? shiftEndMin - shiftStartMin
        : 24 * 60 - shiftStartMin + shiftEndMin;
    const extraMinutes = workedMinutes - standardShiftMinutes;
    if (extraMinutes >= 30) {
      shiftStatus = 'OVERTIME';
      overtimeMinutes = extraMinutes;
    } else if (workedMinutes < standardShiftMinutes - 15) {
      shiftStatus = 'EARLY_OUT';
    }
  }

  // Anomaly detection: GPS accuracy, impossible travel (> 120 km/h), & shared device
  const gpsAccuracyM = parsed.data.gpsAccuracyM ?? parsed.data.accuracyM ?? null;
  const anomalyFlags: string[] = [];
  if (gpsAccuracyM !== null && gpsAccuracyM > 150) {
    anomalyFlags.push('GPS_LOW_ACCURACY');
  }
  if (hseWarning) {
    anomalyFlags.push('HSE_EXPIRED');
  }
  const clientMs =
    parsed.data.clientTimestampMs ??
    (parsed.data.clientRecordedAt ? Date.parse(parsed.data.clientRecordedAt) : NaN);
  if (Number.isFinite(clientMs) && Math.abs(now.getTime() - clientMs) > CLOCK_DRIFT_THRESHOLD_MS) {
    anomalyFlags.push('CLIENT_CLOCK_DRIFT');
  }

  const fourHoursAgo = new Date(now.getTime() - 4 * 60 * 60 * 1000);
  if (latestLog && latestLog.serverTimestamp >= fourHoursAgo) {
    const travelM = calculateHaversineDistanceM(
      Number(latestLog.lat),
      Number(latestLog.lng),
      parsed.data.lat,
      parsed.data.lng
    );
    const elapsedHours = (now.getTime() - latestLog.serverTimestamp.getTime()) / 3_600_000;
    if (elapsedHours > 0 && travelM / 1000 / elapsedHours > 120) {
      anomalyFlags.push('SUSPICIOUS_TRAVEL');
    }
  }

  const deviceFingerprint = parsed.data.deviceFingerprint?.trim() || null;
  if (deviceFingerprint) {
    const thirtyMinsAgo = new Date(now.getTime() - 30 * 60 * 1000);
    const sharedDeviceLog = await prisma.attendanceLog.findFirst({
      where: {
        deviceFingerprint,
        employeeId: { not: employee.id },
        serverTimestamp: { gte: thirtyMinsAgo },
      },
      select: { id: true },
    });
    if (sharedDeviceLog) {
      anomalyFlags.push('SHARED_DEVICE_ANOMALY');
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
    if (descriptorToEnroll) {
      await tx.employee.update({
        where: { id: employee.id },
        data: {
          faceDescriptor: descriptorToEnroll,
          faceEnrolledAt: now,
        },
      });
    }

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
        faceMatchStatus,
        faceSimilarity,
        deviceFingerprint,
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
          hseCertExpiry: employee.hseCertExpiry ? getWibParts(employee.hseCertExpiry).isoDate : null,
        },
      });
      queuedOutboxId = outbox.id;
    }

    return { log: created, outboxId: queuedOutboxId };
  });

  if (outboxId) {
    dispatchOutboxById(outboxId).catch(() => {});
  }

  publishAttendanceEvent({
    type: parsed.data.type,
    wibDate: getWibParts(now).isoDate,
    employeeId: employee.id,
    employeeName: employee.fullName,
    projectId: project.id,
    timestampIso: now.toISOString(),
  });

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
      faceMatchStatus,
      faceSimilarity,
    },
    { status: 201 }
  );
}
