import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const roles = ['ACCOUNTING', 'HR_ADMIN', 'DIRECTOR'] as ('ACCOUNTING' | 'HR_ADMIN' | 'DIRECTOR')[];
const createSchema = z.object({ projectId: z.string().uuid(), code: z.string().min(2).max(60), title: z.string().min(2).max(255), amount: z.number().positive(), dueAt: z.string().datetime().optional(), deliveryDocId: z.string().uuid().optional(), retentionPct: z.number().min(0).max(100).default(0), ppnAmount: z.number().nonnegative().default(0), pphAmount: z.number().nonnegative().default(0) });
const patchSchema = z.object({ id: z.string().uuid(), status: z.enum(['PENDING', 'INVOICED', 'SCHEDULED', 'CASH_IN']), cashInAt: z.string().datetime().optional(), amount: z.number().positive().optional(), dueAt: z.string().datetime().nullable().optional(), deliveryDocId: z.string().uuid().nullable().optional(), retentionPct: z.number().min(0).max(100).optional(), ppnAmount: z.number().nonnegative().optional(), pphAmount: z.number().nonnegative().optional() });
export async function GET() {
  const auth = await requireApiSession(roles);
  if (auth.errorResponse) return auth.errorResponse;
  const milestones = await prisma.clientBillingMilestone.findMany({ include: { project: { select: { code: true, name: true } } }, orderBy: [{ dueAt: 'asc' }] });
  return NextResponse.json({ milestones: milestones.map((item) => ({ ...item, amount: Number(item.amount), retentionPct: Number(item.retentionPct), ppnAmount: Number(item.ppnAmount), pphAmount: Number(item.pphAmount) })) });
}
export async function POST(request: NextRequest) {
  const auth = await requireApiSession(['ACCOUNTING']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = createSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid billing milestone', issues: parsed.error.flatten() }, { status: 400 });
  const data = parsed.data;
  if (data.deliveryDocId && !(await prisma.vendorDeliveryDoc.findFirst({ where: { id: data.deliveryDocId, status: 'VERIFIED' } }))) return NextResponse.json({ error: 'Billing milestone must link a verified delivery / BAST document' }, { status: 409 });
  const milestone = await prisma.clientBillingMilestone.create({ data: { ...data, dueAt: data.dueAt ? new Date(data.dueAt) : null } });
  await prisma.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: 'CLIENT_BILLING_MILESTONE_CREATED', entityType: 'ClientBillingMilestone', entityId: milestone.id, projectId: milestone.projectId, metadata: { code: milestone.code, amount: Number(milestone.amount), timezone: 'Asia/Jakarta' } } });
  return NextResponse.json({ milestone }, { status: 201 });
}
export async function PATCH(request: NextRequest) {
  const auth = await requireApiSession(['ACCOUNTING']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = patchSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid billing milestone update' }, { status: 400 });
  const { id, status, cashInAt, dueAt, ...rest } = parsed.data;
  const milestone = await prisma.clientBillingMilestone.update({ where: { id }, data: { ...rest, ...(status ? { status } : {}), ...(cashInAt ? { cashInAt: new Date(cashInAt) } : status === 'CASH_IN' ? { cashInAt: new Date() } : {}), ...('dueAt' in parsed.data ? { dueAt: dueAt ? new Date(dueAt) : null } : {}) } }).catch(() => null);
  if (!milestone) return NextResponse.json({ error: 'Billing milestone not found' }, { status: 404 });
  await prisma.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: status === 'CASH_IN' ? 'CLIENT_CASH_IN_RECORDED' : 'CLIENT_BILLING_MILESTONE_UPDATED', entityType: 'ClientBillingMilestone', entityId: milestone.id, projectId: milestone.projectId, metadata: { status: milestone.status, cashInAt: milestone.cashInAt?.toISOString() ?? null, timezone: 'Asia/Jakarta' } } });
  return NextResponse.json({ milestone });
}
