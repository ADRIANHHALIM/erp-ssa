import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

const schema = z.object({ boqId: z.string().min(1), fromRevision: z.number().int().nonnegative(), toRevision: z.number().int().positive() });
type Row = Record<string, unknown>;
function rows(value: unknown): Row[] {
  if (Array.isArray(value)) return value.filter((item): item is Row => !!item && typeof item === 'object');
  if (value && typeof value === 'object' && Array.isArray((value as Row).items)) return (value as { items: Row[] }).items;
  return [];
}
function key(row: Row, index: number) { return String(row.itemCode ?? row.code ?? row.lineNo ?? row.id ?? index); }
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiSession(['ESTIMATOR', 'DIRECTOR', 'PROCUREMENT']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid revision comparison' }, { status: 400 });
  const { id } = await params;
  if (!(await prisma.tenderPackage.findUnique({ where: { id }, select: { id: true } }))) return NextResponse.json({ error: 'Tender not found' }, { status: 404 });
  const snapshots = await prisma.boqRevisionSnapshot.findMany({ where: { boqId: parsed.data.boqId, revisionNumber: { in: [parsed.data.fromRevision, parsed.data.toRevision] } } });
  const before = snapshots.find((snapshot) => snapshot.revisionNumber === parsed.data.fromRevision);
  const after = snapshots.find((snapshot) => snapshot.revisionNumber === parsed.data.toRevision);
  if (!before || !after) return NextResponse.json({ error: 'BoQ snapshots not found' }, { status: 404 });
  const oldRows = new Map(rows(before.snapshotItems).map((row, index) => [key(row, index), row]));
  const newRows = new Map(rows(after.snapshotItems).map((row, index) => [key(row, index), row]));
  const deltas: { type: string; key: string; before: Row | null; after: Row | null }[] = [];
  for (const [rowKey, row] of newRows) {
    const old = oldRows.get(rowKey);
    if (!old) { deltas.push({ type: 'ADDED', key: rowKey, before: null, after: row }); continue; }
    const changedSpec = ['itemName', 'description', 'specification'].some((field) => old[field] !== row[field]);
    const changedVolume = ['quantity', 'qty', 'volume'].some((field) => old[field] !== row[field]);
    if (changedSpec) deltas.push({ type: 'SPEC_CHANGED', key: rowKey, before: old, after: row });
    else if (changedVolume) deltas.push({ type: 'VOLUME_CHANGED', key: rowKey, before: old, after: row });
  }
  for (const [rowKey, row] of oldRows) if (!newRows.has(rowKey)) deltas.push({ type: 'REMOVED', key: rowKey, before: row, after: null });
  return NextResponse.json({ tenderId: id, fromRevision: parsed.data.fromRevision, toRevision: parsed.data.toRevision, deltas, requoteDeltaItemKeys: deltas.filter((delta) => delta.type !== 'REMOVED').map((delta) => delta.key) });
}
