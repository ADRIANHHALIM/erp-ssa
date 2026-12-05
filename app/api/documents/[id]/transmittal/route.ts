import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const schema = z.object({ recipientEmail: z.string().email(), notes: z.string().max(2000).optional() });
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['DOC_CONTROL', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Valid recipientEmail is required' }, { status: 400 });
  const { id } = await params;
  const document = await prisma.controlledDocument.findUnique({ where: { id } });
  if (!document) return NextResponse.json({ error: 'Document not found' }, { status: 404 });
  const reference = `TR-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`;
  const transmittal = await prisma.documentTransmittal.create({ data: { documentId: id, reference, recipientEmail: parsed.data.recipientEmail, notes: parsed.data.notes ?? null } });
  await prisma.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: 'DOCUMENT_TRANSMITTED', entityType: 'DocumentTransmittal', entityId: transmittal.id, projectId: document.projectId, metadata: { reference, documentNumber: document.documentNumber, recipientEmail: parsed.data.recipientEmail, timezone: 'Asia/Jakarta' } } });
  return NextResponse.json({ transmittal }, { status: 201 });
}
