import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { buildCategorizedKey, getObjectStream, putObject } from '@/lib/storage';

const ROLES: ('DOC_CONTROL' | 'HR_ADMIN' | 'DIRECTOR' | 'ESTIMATOR' | 'PROCUREMENT' | 'LEGAL' | 'ACCOUNTING')[] = ['DOC_CONTROL', 'HR_ADMIN', 'DIRECTOR', 'ESTIMATOR', 'PROCUREMENT', 'LEGAL', 'ACCOUNTING'];
const MAX_FILE = 25 * 1024 * 1024;

export async function GET(request: NextRequest) {
  const auth = await requireApiSession(ROLES);
  if (auth.errorResponse) return auth.errorResponse;
  const id = request.nextUrl.searchParams.get('id');
  if (id) {
    const document = await prisma.controlledDocument.findUnique({ where: { id }, include: { revisions: { select: { id: true, revision: true, documentNumber: true, status: true } } } });
    if (!document) return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    if (document.status === 'SUPERSEDED' && (request.nextUrl.searchParams.get('archive') !== 'true' || !request.nextUrl.searchParams.get('reason')?.trim())) return NextResponse.json({ error: 'Superseded documents require archive acknowledgement and reason' }, { status: 409 });
    const stored = await getObjectStream(document.fileKey);
    if (!stored) return NextResponse.json({ error: 'Document file not found' }, { status: 404 });
    return new NextResponse(stored.stream, { headers: { 'Content-Type': stored.contentType, 'Content-Disposition': `inline; filename="${document.documentNumber ?? document.title}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  }
  const projectId = request.nextUrl.searchParams.get('projectId') ?? undefined;
  const documents = await prisma.controlledDocument.findMany({ where: projectId ? { projectId } : {}, select: { id: true, tenderId: true, projectId: true, documentNumber: true, documentType: true, revision: true, supersedesId: true, createdById: true, title: true, status: true, reviewNotes: true, createdAt: true, transmittals: { orderBy: { sentAt: 'desc' }, take: 1 } }, orderBy: [{ projectId: 'asc' }, { documentType: 'asc' }, { revision: 'desc' }] });
  return NextResponse.json({ documents });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiSession(['DOC_CONTROL', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;
  const form = await request.formData();
  const projectId = String(form.get('projectId') ?? '');
  const documentType = String(form.get('documentType') ?? '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 60);
  const title = String(form.get('title') ?? '').trim().slice(0, 255);
  const supersedesId = String(form.get('supersedesId') ?? '').trim() || null;
  const file = form.get('file');
  if (!projectId || !documentType || !title || !(file instanceof File) || !file.size) return NextResponse.json({ error: 'projectId, documentType, title, and file are required' }, { status: 400 });
  if (file.size > MAX_FILE) return NextResponse.json({ error: 'File exceeds 25 MB' }, { status: 413 });
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true, code: true } });
  if (!project) return NextResponse.json({ error: 'Project not found' }, { status: 404 });
  let revision = 0;
  if (supersedesId) {
    const previous = await prisma.controlledDocument.findFirst({ where: { id: supersedesId, projectId, documentType } });
    if (!previous) return NextResponse.json({ error: 'Superseded document must belong to the same project and type' }, { status: 400 });
    revision = previous.revision + 1;
  } else {
    const latest = await prisma.controlledDocument.findFirst({ where: { projectId, documentType }, orderBy: { revision: 'desc' }, select: { revision: true } });
    revision = (latest?.revision ?? -1) + 1;
  }
  const sequence = await prisma.controlledDocument.count({ where: { projectId, documentType } }) + 1;
  const documentNumber = `SSA-${project.code}-${documentType}-${String(sequence).padStart(4, '0')}`;
  const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  const fileKey = buildCategorizedKey('documents', project.code, `${documentNumber}-r${revision}-${randomBytes(6).toString('hex')}.${ext}`);
  await putObject({ key: fileKey, body: Buffer.from(await file.arrayBuffer()), contentType: file.type || 'application/octet-stream' });
  const document = await prisma.$transaction(async (tx) => {
    if (supersedesId) await tx.controlledDocument.update({ where: { id: supersedesId }, data: { status: 'SUPERSEDED' } });
    const created = await tx.controlledDocument.create({ data: { projectId, documentNumber, documentType, revision, supersedesId, createdById: auth.session.sub, title, fileKey, status: 'ACTIVE' } });
    await tx.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: supersedesId ? 'DOCUMENT_REVISION_CREATED' : 'DOCUMENT_CREATED', entityType: 'ControlledDocument', entityId: created.id, metadata: { documentNumber, documentType, revision, supersedesId, timezone: 'Asia/Jakarta' } } });
    return created;
  });
  return NextResponse.json({ document: { id: document.id, documentNumber, documentType, revision, status: document.status, createdAt: document.createdAt.toISOString() } }, { status: 201 });
}
