import { NextResponse } from 'next/server';
import { requireApiSession } from '@/lib/auth';

export async function GET() {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;
  if (auth.session.role === 'VENDOR') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  return NextResponse.json({ error: 'Use /api/hr/payroll' }, { status: 308, headers: { Location: '/api/hr/payroll' } });
}
