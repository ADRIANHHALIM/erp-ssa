import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { hash } from 'bcryptjs';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { buildCategorizedKey, putObject } from '@/lib/storage';

const legalTypes = ['NPWP', 'NIB', 'SBU_IUJK', 'AKTA'] as const;
const fields = ['npwp', 'nib', 'sbuIujk', 'akta'] as const;
const MAX_FILE_SIZE = 25 * 1024 * 1024;
const schema = z.object({ password: z.string().min(12).max(128), picName: z.string().min(2).max(150), phone: z.string().min(6).max(30), bankName: z.string().min(2).max(150), bankAccountName: z.string().min(2).max(150), bankAccountNumber: z.string().min(4).max(80) });

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await prisma.vendorInviteToken.findUnique({ where: { token }, include: { supplier: { select: { name: true, email: true, kycStatus: true } } } });
  if (!invite || invite.usedAt || invite.expiresAt.getTime() <= Date.now()) return NextResponse.json({ error: 'Invitation is invalid, expired, or already used' }, { status: 404 });
  return NextResponse.json({ supplier: { companyName: invite.supplier.name, email: invite.email || invite.supplier.email, kycStatus: invite.supplier.kycStatus }, expiresAt: invite.expiresAt.toISOString() });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await prisma.vendorInviteToken.findUnique({ where: { token }, include: { supplier: true } });
  if (!invite || invite.usedAt || invite.expiresAt.getTime() <= Date.now()) return NextResponse.json({ error: 'Invitation is invalid, expired, or already used' }, { status: 404 });
  const form = await request.formData();
  const parsed = schema.safeParse(Object.fromEntries(['password', 'picName', 'phone', 'bankName', 'bankAccountName', 'bankAccountNumber'].map((key) => [key, String(form.get(key) ?? '')])));
  if (!parsed.success) return NextResponse.json({ error: 'Registration details are invalid', issues: parsed.error.flatten() }, { status: 400 });
  const docs: Record<string, string> = {};
  for (let index = 0; index < fields.length; index++) {
    const file = form.get(fields[index]);
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: `${legalTypes[index]} document is required` }, { status: 400 });
    if (file.size > MAX_FILE_SIZE) return NextResponse.json({ error: `${legalTypes[index]} document exceeds 25 MB` }, { status: 413 });
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) return NextResponse.json({ error: `${legalTypes[index]} must be PDF, JPEG, or PNG` }, { status: 400 });
    const ext = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : 'jpg';
    const key = buildCategorizedKey('legal', invite.supplierId, legalTypes[index] + '-' + randomBytes(8).toString('hex') + '.' + ext);
    await putObject({ key, body: Buffer.from(await file.arrayBuffer()), contentType: file.type });
    docs[legalTypes[index]] = key;
  }
  const passwordHash = await hash(parsed.data.password, 12);
  try {
    await prisma.$transaction(async (tx) => {
      const current = await tx.vendorInviteToken.findUnique({ where: { id: invite.id } });
      if (!current || current.usedAt || current.expiresAt.getTime() <= Date.now()) throw new Error('INVITE_INVALID');
      const organization = await tx.organization.findFirst({ select: { id: true }, orderBy: { code: 'asc' } });
      if (!organization) throw new Error('No organization is configured');
      const user = await tx.user.create({ data: { organizationId: organization.id, email: invite.email, passwordHash, fullName: parsed.data.picName, role: 'VENDOR', supplierId: invite.supplierId } });
      await tx.supplier.update({ where: { id: invite.supplierId }, data: { email: invite.email, phone: parsed.data.phone, picName: parsed.data.picName, bankName: parsed.data.bankName, bankAccountName: parsed.data.bankAccountName, bankAccountNumber: parsed.data.bankAccountNumber, kycStatus: 'PENDING_KYC', legalDocsJson: docs } });
      await tx.vendorInviteToken.update({ where: { id: invite.id }, data: { usedAt: new Date() } });
      await tx.auditLog.create({ data: { actorId: user.id, actorRole: 'VENDOR', action: 'VENDOR_KYC_SUBMITTED', entityType: 'Supplier', entityId: invite.supplierId, metadata: { documents: Object.keys(docs), timezone: 'Asia/Jakarta' } } });
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'INVITE_INVALID') return NextResponse.json({ error: 'Invitation is invalid, expired, or already used' }, { status: 404 });
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') return NextResponse.json({ error: 'An account already uses this email' }, { status: 409 });
    throw error;
  }
  return NextResponse.json({ ok: true, message: 'Registration submitted for Legal KYC review' }, { status: 201 });
}
