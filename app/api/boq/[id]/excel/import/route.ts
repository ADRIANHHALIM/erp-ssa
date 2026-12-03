import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { calculateBoqItemLine, calculateRegionalUnitRates } from '@/lib/boqPricing';
import { parseBoqImportWorkbook } from '@/lib/boqExcel';
import { recomputeBoqTotalsInTx } from '@/lib/boqService';
import { BOQ_FULL_INCLUDE, serializeBoqHeader } from '@/lib/boqSerializer';

const MAX_EXCEL_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(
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
  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: 'Multipart form-data required' }, { status: 400 });
  }

  const file = formData.get('file');
  const sectionId = String(formData.get('sectionId') ?? '').trim();
  const dryRun = String(formData.get('dryRun') ?? 'false') === 'true';

  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Excel file (.xlsx) is required' }, { status: 400 });
  }

  if (file.size === 0 || file.size > MAX_EXCEL_BYTES) {
    return NextResponse.json(
      { error: 'Excel file size must be between 1 byte and 5 MB.' },
      { status: 400 }
    );
  }

  if (!sectionId) {
    return NextResponse.json({ error: 'Target sectionId is required' }, { status: 400 });
  }

  const section = await prisma.boqDivisionSection.findUnique({
    where: { id: sectionId },
    include: { boqHeader: { include: { region: true } } },
  });

  if (!section || section.boqHeaderId !== id) {
    return NextResponse.json({ error: 'BoQ division section not found' }, { status: 404 });
  }

  const isAllowedForSection =
    auth.session.role === section.assignedRole ||
    auth.session.role === 'ESTIMATOR' ||
    auth.session.role === 'HR_ADMIN';

  if (!isAllowedForSection) {
    return NextResponse.json(
      {
        error: `Forbidden: Role ${auth.session.role} cannot import into ${section.division} (owned by ${section.assignedRole}).`,
      },
      { status: 403 }
    );
  }

  const boq = section.boqHeader;
  if (boq.status !== 'DRAFT' && boq.status !== 'AI_AUDITED') {
    return NextResponse.json(
      { error: 'Cannot import items after Master BoQ has been approved.' },
      { status: 409 }
    );
  }
  if (section.status === 'SUBMITTED' || section.status === 'APPROVED') {
    return NextResponse.json(
      { error: `Division section is locked while status is ${section.status}.` },
      { status: 409 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const parsed = parseBoqImportWorkbook(buffer);

  const catalogCodes = Array.from(
    new Set(parsed.validRows.map((r) => r.catalogCode).filter((c): c is string => Boolean(c)))
  );
  const catalogs =
    catalogCodes.length > 0
      ? await prisma.materialCatalog.findMany({ where: { code: { in: catalogCodes } } })
      : [];
  const catalogByCode = new Map(catalogs.map((c) => [c.code, c]));

  const regionParams = {
    materialIndex: Number(boq.region.materialIndex),
    laborIndex: Number(boq.region.laborIndex),
    mobilizationCostPerTon: Number(boq.region.mobilizationCostPerTon),
  };

  const resolvedRows: Array<{
    rowNumber: number;
    catalogId: string | null;
    catalogCode: string | null;
    itemName: string;
    unit: string;
    quantity: number;
    defaultMaterialRate: number;
    defaultLaborRate: number;
    materialUnitRate: number;
    laborUnitRate: number;
    equipmentUnitRate: number;
    equipmentTotal: number;
    unitRateApplied: number;
    totalCost: number;
    isManuallyEdited: boolean;
    notes: string | null;
  }> = [];
  const resolutionErrors = [...parsed.errors];

  for (const row of parsed.validRows) {
    const cat = row.catalogCode ? catalogByCode.get(row.catalogCode) : undefined;
    if (row.catalogCode && !cat) {
      resolutionErrors.push({
        rowNumber: row.rowNumber,
        message: `CatalogCode "${row.catalogCode}" tidak ditemukan di database AHSP.`,
      });
      continue;
    }

    const itemName = row.itemName || cat?.name || '';
    const unit = row.unit || cat?.unit || '';
    if (!itemName || !unit) {
      resolutionErrors.push({
        rowNumber: row.rowNumber,
        message: 'Uraian Pekerjaan dan Satuan tidak boleh kosong.',
      });
      continue;
    }

    let defaultMat = row.materialUnitRate ?? 0;
    let defaultLab = row.laborUnitRate ?? 0;
    let matRate = defaultMat;
    let labRate = defaultLab;
    let eqRate = row.equipmentUnitRate ?? 0;
    let isManuallyEdited = false;

    if (cat) {
      const defaults = calculateRegionalUnitRates(
        {
          baseMaterialRate: Number(cat.baseMaterialRate),
          baseLaborRate: Number(cat.baseLaborRate),
        },
        regionParams
      );
      defaultMat = defaults.defaultMaterialRate;
      defaultLab = defaults.defaultLaborRate;
      const defaultEq = Math.round(Number(cat.baseEquipmentRate) || 0);
      matRate = row.materialUnitRate ?? defaultMat;
      labRate = row.laborUnitRate ?? defaultLab;
      eqRate = row.equipmentUnitRate ?? defaultEq;
      isManuallyEdited = matRate !== defaultMat || labRate !== defaultLab || eqRate !== defaultEq;
    }

    const weightKg = cat ? Number(cat.weightKgPerUnit) : 0;
    const calc = calculateBoqItemLine(row.quantity, matRate, labRate, weightKg, eqRate);

    resolvedRows.push({
      rowNumber: row.rowNumber,
      catalogId: cat?.id ?? null,
      catalogCode: cat?.code ?? null,
      itemName,
      unit,
      quantity: row.quantity,
      defaultMaterialRate: defaultMat,
      defaultLaborRate: defaultLab,
      materialUnitRate: calc.materialUnitRate,
      laborUnitRate: calc.laborUnitRate,
      equipmentUnitRate: calc.equipmentUnitRate,
      equipmentTotal: calc.equipmentTotal,
      unitRateApplied: calc.unitRateApplied,
      totalCost: calc.totalCost,
      isManuallyEdited,
      notes: row.notes,
    });
  }

  if (dryRun) {
    return NextResponse.json({
      dryRun: true,
      totalRows: parsed.totalRows,
      validCount: resolvedRows.length,
      errorCount: resolutionErrors.length,
      errors: resolutionErrors,
      previewRows: resolvedRows,
    });
  }

  if (resolvedRows.length === 0) {
    return NextResponse.json(
      {
        error: 'Tidak ada baris valid untuk diimpor.',
        errors: resolutionErrors,
      },
      { status: 400 }
    );
  }

  await prisma.$transaction(async (tx) => {
    const existingCount = await tx.boqItem.count({ where: { sectionId: section.id } });
    await tx.boqItem.createMany({
      data: resolvedRows.map((row, idx) => ({
        boqHeaderId: boq.id,
        sectionId: section.id,
        lineNo: existingCount + idx + 1,
        catalogId: row.catalogId,
        itemName: row.itemName,
        unit: row.unit,
        quantity: row.quantity,
        materialUnitRate: row.materialUnitRate,
        laborUnitRate: row.laborUnitRate,
        equipmentUnitRate: row.equipmentUnitRate,
        equipmentTotal: row.equipmentTotal,
        defaultMaterialRate: row.defaultMaterialRate,
        defaultLaborRate: row.defaultLaborRate,
        isManuallyEdited: row.isManuallyEdited,
        overrideReason: row.isManuallyEdited ? 'Imported via Excel (.xlsx)' : null,
        unitRateApplied: row.unitRateApplied,
        totalCost: row.totalCost,
        notes: row.notes,
      })),
    });

    if (section.status === 'NOT_STARTED' || section.status === 'REVISION_REQUESTED') {
      await tx.boqDivisionSection.update({
        where: { id: section.id },
        data: { status: 'DRAFT' },
      });
    }

    await recomputeBoqTotalsInTx(tx, boq.id);
  });

  const [freshBoq, baseRegion] = await Promise.all([
    prisma.boqHeader.findUniqueOrThrow({
      where: { id: boq.id },
      include: BOQ_FULL_INCLUDE,
    }),
    prisma.region.findUnique({ where: { code: 'BANTEN-CIKANDE' } }),
  ]);

  return NextResponse.json({
    dryRun: false,
    importedCount: resolvedRows.length,
    skippedErrors: resolutionErrors,
    boq: serializeBoqHeader(freshBoq, baseRegion),
  });
}
