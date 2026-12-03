import { NextRequest, NextResponse } from 'next/server';
import { BoqDivision } from '@prisma/client';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { BOQ_DIVISION_MAP } from '@/lib/businessModules';
import { buildBoqTemplateWorkbook } from '@/lib/boqExcel';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession([
    'ESTIMATOR',
    'HR_ADMIN',
    'ENG_CIVIL',
    'ENG_MECHANICAL',
    'ENG_ELECTRICAL',
  ]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const divisionParam = searchParams.get('division') as BoqDivision | null;

  const boq = await prisma.boqHeader.findUnique({
    where: { id },
    include: { project: { select: { code: true } } },
  });
  if (!boq) {
    return NextResponse.json({ error: 'BoQ not found' }, { status: 404 });
  }

  const catalogSamples = await prisma.materialCatalog.findMany({
    where: divisionParam ? { division: divisionParam } : undefined,
    take: 5,
    orderBy: { code: 'asc' },
  });

  const divisionLabel = divisionParam
    ? BOQ_DIVISION_MAP[divisionParam]?.label ?? divisionParam
    : 'Semua Divisi';

  const buf = buildBoqTemplateWorkbook({
    divisionLabel,
    catalogSamples: catalogSamples.map((c) => ({
      code: c.code,
      name: c.name,
      unit: c.unit,
      baseMaterialRate: Number(c.baseMaterialRate),
      baseLaborRate: Number(c.baseLaborRate),
      baseEquipmentRate: Number(c.baseEquipmentRate),
    })),
  });

  const filename = `Template-BoQ-${boq.project.code}-${divisionParam ?? 'ALL'}.xlsx`;
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
