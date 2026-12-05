import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export const SESSION_COOKIE_NAME = 'ssa_session';
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export type SsaRole =
  | 'HR_ADMIN'
  | 'DIRECTOR'
  | 'ESTIMATOR'
  | 'PROCUREMENT'
  | 'ENG_CIVIL'
  | 'ENG_MECHANICAL'
  | 'ENG_ELECTRICAL'
  | 'WORKER'
  | 'DOC_CONTROL'
  | 'LEGAL'
  | 'ACCOUNTING'
  | 'VENDOR';

export const ENGINEERING_ROLES: SsaRole[] = [
  'ENG_CIVIL',
  'ENG_MECHANICAL',
  'ENG_ELECTRICAL',
];

export const BOQ_REVIEWER_ROLES: SsaRole[] = ['HR_ADMIN', 'ESTIMATOR', 'DIRECTOR'];

export interface SessionPayload {
  sub: string;
  email: string;
  fullName: string;
  role: SsaRole;
  organizationId: string;
  supplierId?: string;
}

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET environment variable must be set in production.');
    }
    return new TextEncoder().encode('pt-ssa-local-dev-only-secret-change-in-prod');
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({
    email: payload.email,
    fullName: payload.fullName,
    role: payload.role,
    organizationId: payload.organizationId,
    ...(payload.supplierId ? { supplierId: payload.supplierId } : {}),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      algorithms: ['HS256'],
    });

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.fullName !== 'string' ||
      typeof payload.role !== 'string' ||
      typeof payload.organizationId !== 'string' ||
      (payload.role === 'VENDOR' && typeof payload.supplierId !== 'string')
    ) {
      return null;
    }

    return {
      sub: payload.sub,
      email: payload.email,
      fullName: payload.fullName,
      role: payload.role as SsaRole,
      organizationId: payload.organizationId,
      ...(typeof payload.supplierId === 'string' ? { supplierId: payload.supplierId } : {}),
    };
  } catch {
    return null;
  }
}

export async function getServerSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireApiSession(allowedRoles?: SsaRole[]): Promise<
  | { session: SessionPayload; errorResponse?: never }
  | { session?: never; errorResponse: NextResponse }
> {
  const session = await getServerSession();
  if (!session) {
    return {
      errorResponse: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }

  if (allowedRoles && !allowedRoles.includes(session.role)) {
    return {
      errorResponse: NextResponse.json({ error: 'Forbidden: insufficient role' }, { status: 403 }),
    };
  }

  return { session };
}

export async function requireVendorSession(): Promise<
  | { session: SessionPayload & { role: 'VENDOR'; supplierId: string }; errorResponse?: never }
  | { session?: never; errorResponse: NextResponse }
> {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth;
  if (auth.session.role !== 'VENDOR' || !auth.session.supplierId?.trim()) {
    return { errorResponse: NextResponse.json({ error: 'Vendor session required' }, { status: 403 }) };
  }
  return { session: auth.session as SessionPayload & { role: 'VENDOR'; supplierId: string } };
}

export function buildSessionCookieOptions(maxAge = SESSION_TTL_SECONDS, isHttps = false) {
  const forceSecure = process.env.COOKIE_SECURE === 'true';
  const forceInsecure = process.env.COOKIE_SECURE === 'false';
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure: forceInsecure ? false : forceSecure || isHttps,
    maxAge,
  };
}

export interface AttendanceEmbedPayload {
  sub: string;
  employeeId: string;
  employeeNik: string;
  fullName: string;
  role: SsaRole;
  projectId: string;
  projectCode: string;
  projectName: string;
  geofence: {
    lat: number;
    lng: number;
    radiusM: number;
  };
  hseCertName: string | null;
  hseCertExpiry: string | null;
  isDemoImpersonation: boolean;
  livenessSequence?: Array<'UP' | 'DOWN' | 'LEFT' | 'RIGHT'>;
  challengeNonce?: string;
}

export async function signAttendanceEmbedToken(
  payload: AttendanceEmbedPayload
): Promise<string> {
  return new SignJWT({
    purpose: 'attendance_embed',
    ...payload,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(getJwtSecret());
}

export async function verifyAttendanceEmbedToken(
  token: string
): Promise<AttendanceEmbedPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      algorithms: ['HS256'],
    });
    if (payload.purpose !== 'attendance_embed') return null;
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.employeeId !== 'string' ||
      typeof payload.projectId !== 'string'
    ) {
      return null;
    }
    return payload as unknown as AttendanceEmbedPayload;
  } catch {
    return null;
  }
}
