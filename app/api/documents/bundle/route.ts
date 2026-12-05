import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { getObjectStream } from '@/lib/storage';

export async function POST(request: NextRequest) {
  const auth = await requireApiSession(['DOC_CONTROL', 'HR_ADMIN', 'DIRECTOR', 'ESTIMATOR', 'PROCUREMENT', 'ACCOUNTING']);
  if (auth.errorResponse) return auth.errorResponse;
  const body = await request.json().catch(() => null) as { projectId?: string; documentIds?: string[]; bundleType?: string } | null;
  if (!body?.projectId || !Array.isArray(body.documentIds) || !body.documentIds.length || body.documentIds.length > 30) return NextResponse.json({ error: 'projectId and 1-30 documentIds are required' }, { status: 400 });
  const documents = await prisma.controlledDocument.findMany({ where: { id: { in: body.documentIds }, projectId: body.projectId, status: 'ACTIVE' } });
  if (documents.length !== new Set(body.documentIds).size) return NextResponse.json({ error: 'All documents must be active and belong to the selected project' }, { status: 400 });
  const files: Array<{ name: string; data: Buffer }> = [];
  for (const document of documents) {
    const stored = await getObjectStream(document.fileKey);
    if (!stored || stored.contentType !== 'application/pdf') return NextResponse.json({ error: `Document ${document.documentNumber} is missing or is not a PDF` }, { status: 400 });
    const reader = stored.stream.getReader(); const chunks: Uint8Array[] = [];
    while (true) { const { done, value } = await reader.read(); if (done) break; if (value) chunks.push(value); }
    files.push({ name: `${document.documentNumber}.pdf`, data: Buffer.concat(chunks) });
  }
  const form = new FormData();
  for (const file of files) form.append('fileInput', new Blob([new Uint8Array(file.data)], { type: 'application/pdf' }), file.name);
  const base = (process.env.STIRLING_PDF_URL || 'http://stirling-pdf:8080').replace(/\/$/, '');
  const response = await fetch(`${base}/api/v1/general/merge-pdfs`, { method: 'POST', body: form });
  if (!response.ok) return NextResponse.json({ error: 'PDF merge service is unavailable' }, { status: 503 });
  await prisma.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: 'DOCUMENT_BUNDLE_CREATED', entityType: 'Project', entityId: body.projectId, projectId: body.projectId, metadata: { bundleType: body.bundleType ?? 'TENDER', documentIds: body.documentIds, timezone: 'Asia/Jakarta' } } });
  const buffer = new Uint8Array(await response.arrayBuffer());
  return new NextResponse(buffer, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="SSA-${body.bundleType ?? 'BUNDLE'}-${body.projectId}.pdf"`, 'Cache-Control': 'no-store' } });
}
