import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { buildCategorizedKey, putObject } from '@/lib/storage';

export async function GET() {
  const auth = await requireApiSession(['LEGAL', 'DIRECTOR', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;
  const guarantees = await prisma.bankGuarantee.findMany({ orderBy: { expiryDate: 'asc' } });
  return NextResponse.json({ guarantees });
}
export async function POST(request: NextRequest) {
  const auth = await requireApiSession(['LEGAL']);
  if (auth.errorResponse) return auth.errorResponse;
  const form = await request.formData();
  const parsed = z.object({ contractId: z.string().uuid(), type: z.enum(['BID_BOND', 'PERFORMANCE_BOND', 'APG']), reference: z.string().min(2).max(100), amount: z.coerce.number().positive(), expiryDate: z.string().datetime(), supplierId: z.string().uuid().optional(), notes: z.string().max(2000).optional() }).safeParse(Object.fromEntries(['contractId','type','reference','amount','expiryDate','supplierId','notes'].map((key) => [key, String(form.get(key) ?? '')])));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid guarantee details', issues: parsed.error.flatten() }, { status: 400 });
  if (!(await prisma.legalContract.findUnique({ where: { id: parsed.data.contractId } }))) return NextResponse.json({ error: 'Contract not found' }, { status: 404 });
  const file = form.get('file'); let fileKey: string | undefined;
  if (file instanceof File && file.size) {
    if (file.size > 25 * 1024 * 1024) return NextResponse.json({ error: 'File exceeds 25 MB' }, { status: 413 });
    fileKey = buildCategorizedKey('legal', parsed.data.contractId, `guarantee-${randomBytes(8).toString('hex')}.pdf`);
    await putObject({ key: fileKey, body: Buffer.from(await file.arrayBuffer()), contentType: 'application/pdf' });
  }
  const guarantee = await prisma.bankGuarantee.create({ data: { ...parsed.data, expiryDate: new Date(parsed.data.expiryDate), fileKey: fileKey ?? null, notes: parsed.data.notes || null } });
  await prisma.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: 'BANK_GUARANTEE_REGISTERED', entityType: 'BankGuarantee', entityId: guarantee.id, metadata: { reference: guarantee.reference, expiryDate: guarantee.expiryDate.toISOString(), timezone: 'Asia/Jakarta' } } });
  return NextResponse.json({ guarantee }, { status: 201 });
}
