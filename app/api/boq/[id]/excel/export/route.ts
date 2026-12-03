import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { BOQ_FULL_INCLUDE, serializeBoqHeader } from '@/lib/boqSerializer';
import { buildBoqExportWorkbook } from '@/lib/boqExcel';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession([
    'HR_ADMIN',
    'DIRECTOR',
    'ESTIMATOR',
    'PROCUREMENT',
    'ENG_CIVIL',
    'ENG_MECHANICAL',
    'ENG_ELECTRICAL',
  ]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const boq = await prisma.boqHeader.findUnique({
    where: { id },
    include: BOQ_FULL_INCLUDE,
  });

  if (!boq) {
    return NextResponse.json({ error: 'BoQ not found' }, { status: 404 });
  }

  const serialized = serializeBoqHeader(boq, null);
  const buf = buildBoqExportWorkbook({
    title: serialized.title,
    version: serialized.version,
    status: serialized.status,
    project: serialized.project,
    region: serialized.region,
    rabSummary: serialized.rabSummary,
    sections: serialized.sections.map((s) => ({
      division: s.division,
      status: s.status,
      sectionTotal: s.sectionTotal,
      items: s.items.map((it) => ({
        lineNo: it.lineNo,
        itemName: it.itemName,
        unit: it.unit,
        quantity: it.quantity,
        materialUnitRate: it.materialUnitRate,
        laborUnitRate: it.laborUnitRate,
        equipmentUnitRate: it.equipmentUnitRate,
        unitRateApplied: it.unitRateApplied,
        totalCost: it.totalCost,
        procuredQuantity: it.procuredQuantity,
        notes: it.notes,
      })),
    })),
  });

  const filename = `PT-SSA-RAB-BoQ-${boq.project.code}-v${boq.version}.xlsx`;
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
