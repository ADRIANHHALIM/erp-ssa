import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const createHolidaySchema = z.object({
  holidayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD wajib diisi'),
  name: z.string().min(3).max(200).trim(),
  isNational: z.boolean().default(true),
});

export async function GET() {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const holidays = await prisma.publicHoliday.findMany({
    orderBy: { holidayDate: 'asc' },
  });

  return NextResponse.json({ holidays });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiSession(['HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = createHolidaySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid holiday payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const holiday = await prisma.publicHoliday.upsert({
    where: { holidayDate: parsed.data.holidayDate },
    update: { name: parsed.data.name, isNational: parsed.data.isNational },
    create: parsed.data,
  });

  return NextResponse.json({ holiday }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireApiSession(['HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Holiday id is required' }, { status: 400 });
  }

  await prisma.publicHoliday.delete({ where: { id } }).catch(() => null);
  return NextResponse.json({ deleted: true });
}
