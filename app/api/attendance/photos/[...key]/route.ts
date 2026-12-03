import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { isValidStorageSegment, readStoredPhoto } from '@/lib/storage';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ key: string[] }> }
) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;
  const session = auth.session;

  const { key } = await context.params;
  if (!Array.isArray(key) || key.length === 0 || !key.every(isValidStorageSegment)) {
    return NextResponse.json({ error: 'Invalid photo key' }, { status: 400 });
  }

  const storageKey = key.join('/');
  const photoUrl = `/api/attendance/photos/${storageKey}`;

  const anyLog = await prisma.attendanceLog.findFirst({
    where: { photoUrl },
    select: { id: true },
  });

  if (!anyLog) {
    return NextResponse.json({ error: 'Attendance photo not found' }, { status: 404 });
  }

  const isPrivileged = session.role === 'HR_ADMIN' || session.role === 'DIRECTOR';
  if (!isPrivileged) {
    const ownedLog = await prisma.attendanceLog.findFirst({
      where: {
        photoUrl,
        employee: { userId: session.sub },
      },
      select: { id: true },
    });
    if (!ownedLog) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  const stored = await readStoredPhoto(storageKey);
  if (!stored) {
    return NextResponse.json({ error: 'Photo file not found in storage' }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(stored.buffer), {
    status: 200,
    headers: {
      'Content-Type': stored.contentType,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=3600',
      'Content-Disposition': 'inline',
    },
  });
}
