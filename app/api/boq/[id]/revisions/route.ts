import { NextRequest, NextResponse } from 'next/server';
import { BoqDivision } from '@prisma/client';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

interface SnapshotItem {
  id: string;
  lineNo: number;
  itemName: string;
  unit: string;
  quantity: number;
  materialUnitRate: number;
  laborUnitRate: number;
  equipmentUnitRate: number;
  unitRateApplied: number;
  totalCost: number;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const sectionId = searchParams.get('sectionId');
  const division = searchParams.get('division') as BoqDivision | null;

  const boq = await prisma.boqHeader.findUnique({
    where: { id },
    select: { id: true, title: true },
  });
  if (!boq) {
    return NextResponse.json({ error: 'BoQ not found' }, { status: 404 });
  }

  const snapshots = await prisma.boqRevisionSnapshot.findMany({
    where: {
      boqId: id,
      ...(sectionId ? { sectionId } : {}),
      ...(division ? { division } : {}),
    },
    orderBy: [{ sectionId: 'asc' }, { revisionNumber: 'asc' }],
  });

  const authorIds = Array.from(
    new Set(snapshots.map((s) => s.createdById).filter((uid): uid is string => Boolean(uid)))
  );
  const authors =
    authorIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: authorIds } },
          select: { id: true, fullName: true, role: true },
        })
      : [];
  const authorById = new Map(authors.map((u) => [u.id, u]));

  const liveItems = await prisma.boqItem.findMany({
    where: {
      boqHeaderId: id,
      ...(sectionId ? { sectionId } : {}),
    },
    orderBy: [{ lineNo: 'asc' }, { itemName: 'asc' }],
  });

  const formatted = snapshots.map((snap) => ({
    id: snap.id,
    boqId: snap.boqId,
    sectionId: snap.sectionId,
    division: snap.division,
    revisionNumber: snap.revisionNumber,
    label: snap.label,
    totalBefore: Number(snap.totalBefore),
    totalAfter: Number(snap.totalAfter),
    reviewNotes: snap.reviewNotes,
    createdAt: snap.createdAt,
    createdBy: snap.createdById ? (authorById.get(snap.createdById) ?? null) : null,
    snapshotItems: (Array.isArray(snap.snapshotItems) ? snap.snapshotItems : []) as unknown as SnapshotItem[],
  }));

  return NextResponse.json({
    boqId: id,
    snapshots: formatted,
    liveItems: liveItems.map((it) => ({
      id: it.id,
      sectionId: it.sectionId,
      lineNo: it.lineNo,
      itemName: it.itemName,
      unit: it.unit,
      quantity: Number(it.quantity),
      materialUnitRate: Number(it.materialUnitRate),
      laborUnitRate: Number(it.laborUnitRate),
      equipmentUnitRate: Number(it.equipmentUnitRate),
      unitRateApplied: Number(it.unitRateApplied),
      totalCost: Number(it.totalCost),
    })),
  });
}
