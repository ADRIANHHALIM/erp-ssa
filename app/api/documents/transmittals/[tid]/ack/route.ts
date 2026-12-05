import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const schema = z.object({ acknowledgement: z.string().min(2).max(2000) });
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ tid: string }> }) {
  const auth = await requireApiSession(['DOC_CONTROL', 'HR_ADMIN', 'DIRECTOR', 'PROCUREMENT', 'ESTIMATOR', 'LEGAL', 'ACCOUNTING']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Acknowledgement is required' }, { status: 400 });
  const { tid } = await params;
  const result = await prisma.documentTransmittal.updateMany({ where: { id: tid, acknowledgedAt: null }, data: { acknowledgedAt: new Date(), acknowledgement: parsed.data.acknowledgement } });
  if (!result.count) return NextResponse.json({ error: 'Transmittal not found or already acknowledged' }, { status: 404 });
  const transmittal = await prisma.documentTransmittal.findUnique({ where: { id: tid }, include: { document: { select: { projectId: true, documentNumber: true } } } });
  if (transmittal) await prisma.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: 'DOCUMENT_TRANSMITTAL_ACKNOWLEDGED', entityType: 'DocumentTransmittal', entityId: tid, projectId: transmittal.document.projectId, metadata: { reference: transmittal.reference, documentNumber: transmittal.document.documentNumber, timezone: 'Asia/Jakarta' } } });
  return NextResponse.json({ transmittal });
}
