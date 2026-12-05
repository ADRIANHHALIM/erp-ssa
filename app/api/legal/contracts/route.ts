import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const roles = ['LEGAL', 'DIRECTOR', 'HR_ADMIN'] as ('LEGAL' | 'DIRECTOR' | 'HR_ADMIN')[];
const checklist = z.object({ liquidatedDamages: z.string().min(2), retentionPct: z.number().min(0).max(100), paymentTerms: z.string().min(2), forceMajeure: z.string().min(2), warrantyMonths: z.number().int().nonnegative().max(240) });
const createSchema = z.object({ contractNo: z.string().min(3).max(100), tenderId: z.string().optional(), projectId: z.string().optional(), supplierId: z.string().optional(), contractType: z.enum(['CLIENT_SPK', 'SUBCONTRACT']), counterpartyName: z.string().min(2).max(255), riskChecklist: checklist, fileKey: z.string().max(500).optional() });
const patchSchema = z.object({ id: z.string().uuid(), status: z.enum(['DRAFT', 'IN_REVIEW', 'SIGNED', 'TERMINATED']).optional(), riskChecklist: checklist.optional(), fileKey: z.string().max(500).optional() });

export async function GET() {
  const auth = await requireApiSession(roles);
  if (auth.errorResponse) return auth.errorResponse;
  const contracts = await prisma.legalContract.findMany({ include: { project: { select: { code: true, name: true } } }, orderBy: { contractNo: 'asc' } });
  return NextResponse.json({ contracts });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiSession(['LEGAL']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = createSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Contract fields and full risk checklist are required', issues: parsed.error.flatten() }, { status: 400 });
  const data = parsed.data;
  const contract = await prisma.legalContract.create({ data: { contractNo: data.contractNo, tenderId: data.tenderId, projectId: data.projectId, supplierId: data.supplierId, contractType: data.contractType, counterpartyName: data.counterpartyName, riskChecklist: data.riskChecklist, liquidatedDamages: data.riskChecklist.liquidatedDamages, retentionPct: data.riskChecklist.retentionPct, paymentTerms: data.riskChecklist.paymentTerms, forceMajeure: data.riskChecklist.forceMajeure, warrantyMonths: data.riskChecklist.warrantyMonths, fileKey: data.fileKey } });
  await prisma.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: 'LEGAL_CONTRACT_CREATED', entityType: 'LegalContract', entityId: contract.id, projectId: data.projectId, metadata: { contractNo: contract.contractNo, contractType: contract.contractType, timezone: 'Asia/Jakarta' } } });
  return NextResponse.json({ contract }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireApiSession(['LEGAL', 'DIRECTOR']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = patchSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid contract update' }, { status: 400 });
  const current = await prisma.legalContract.findUnique({ where: { id: parsed.data.id } });
  if (!current) return NextResponse.json({ error: 'Contract not found' }, { status: 404 });
  if (parsed.data.status === 'SIGNED' && auth.session.role !== 'DIRECTOR') return NextResponse.json({ error: 'Director sign-off is required' }, { status: 403 });
  const risk = parsed.data.riskChecklist;
  if (parsed.data.status === 'SIGNED' && !risk && !current.riskChecklist) return NextResponse.json({ error: 'Complete the contract risk checklist before sign-off' }, { status: 409 });
  const contract = await prisma.$transaction(async (tx) => {
    const updated = await tx.legalContract.update({ where: { id: current.id }, data: { ...('status' in parsed.data ? { status: parsed.data.status } : {}), ...('fileKey' in parsed.data ? { fileKey: parsed.data.fileKey } : {}), ...(risk ? { riskChecklist: risk, liquidatedDamages: risk.liquidatedDamages, retentionPct: risk.retentionPct, paymentTerms: risk.paymentTerms, forceMajeure: risk.forceMajeure, warrantyMonths: risk.warrantyMonths } : {}), ...(parsed.data.status === 'SIGNED' ? { signedAt: new Date() } : {}) } });
    if (parsed.data.status === 'SIGNED' && current.tenderId) await tx.tenderPackage.update({ where: { id: current.tenderId }, data: { status: 'AWARDED_ACTIVE' } });
    if (parsed.data.status === 'SIGNED' && current.projectId) await tx.project.update({ where: { id: current.projectId }, data: { status: 'AWARDED_ACTIVE' } });
    await tx.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: parsed.data.status === 'SIGNED' ? 'LEGAL_CONTRACT_SIGNED' : 'LEGAL_CONTRACT_UPDATED', entityType: 'LegalContract', entityId: updated.id, projectId: current.projectId, metadata: { contractNo: current.contractNo, status: updated.status, timezone: 'Asia/Jakarta' } } });
    return updated;
  });
  return NextResponse.json({ contract });
}
