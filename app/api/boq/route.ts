import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { calculateBoqItemLine, calculateRegionalUnitRates } from '@/lib/boqPricing';
import { ensureBoqSectionsInTx, recomputeBoqTotalsInTx } from '@/lib/boqService';
import { BOQ_FULL_INCLUDE, serializeBoqHeader } from '@/lib/boqSerializer';

const createBoqSchema = z.object({
  projectId: z.string().uuid(),
  regionId: z.string().uuid(),
  title: z.string().min(3).max(255),
  items: z
    .array(
      z.object({
        catalogId: z.string().uuid(),
        quantity: z.number().positive(),
        notes: z.string().optional(),
      })
    )
    .optional(),
});

export async function GET(request: NextRequest) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;
  if (auth.session.role === 'VENDOR') return NextResponse.json({ error: 'Forbidden: internal BoQ data is not available to vendors' }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('projectId');

  const [boqs, baseRegion] = await Promise.all([
    prisma.boqHeader.findMany({
      where: projectId ? { projectId } : undefined,
      orderBy: { createdAt: 'desc' },
      include: BOQ_FULL_INCLUDE,
    }),
    prisma.region.findUnique({
      where: { code: 'BANTEN-CIKANDE' },
    }),
  ]);

  const enriched = boqs.map((boq) => serializeBoqHeader(boq, baseRegion));
  return NextResponse.json({ boqs: enriched });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiSession([
    'ESTIMATOR',
    'HR_ADMIN',
    'DIRECTOR',
    'ENG_CIVIL',
    'ENG_MECHANICAL',
    'ENG_ELECTRICAL',
  ]);
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = createBoqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid BoQ payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const { projectId, regionId, title, items = [] } = parsed.data;

  const [project, region, catalogItems, existingVersionsCount] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId } }),
    prisma.region.findUnique({ where: { id: regionId } }),
    items.length > 0
      ? prisma.materialCatalog.findMany({
          where: { id: { in: items.map((i) => i.catalogId) } },
        })
      : Promise.resolve([]),
    prisma.boqHeader.count({ where: { projectId } }),
  ]);

  if (!project || !region) {
    return NextResponse.json({ error: 'Project or Region not found' }, { status: 404 });
  }

  const catalogMap = new Map(catalogItems.map((c) => [c.id, c]));

  const boq = await prisma.$transaction(async (tx) => {
    const createdHeader = await tx.boqHeader.create({
      data: {
        projectId,
        regionId,
        version: existingVersionsCount + 1,
        title,
        status: 'DRAFT',
        createdById: auth.session.sub,
      },
    });

    const sectionIdsByDivision = await ensureBoqSectionsInTx(tx, createdHeader.id);

    const regionParams = {
      laborIndex: Number(region.laborIndex),
      materialIndex: Number(region.materialIndex),
      mobilizationCostPerTon: Number(region.mobilizationCostPerTon),
    };

    for (let idx = 0; idx < items.length; idx++) {
      const input = items[idx];
      const catalog = catalogMap.get(input.catalogId);
      if (!catalog) throw new Error(`Catalog item ${input.catalogId} not found`);

      const defaults = calculateRegionalUnitRates(
        {
          baseMaterialRate: Number(catalog.baseMaterialRate),
          baseLaborRate: Number(catalog.baseLaborRate),
        },
        regionParams
      );
      const calc = calculateBoqItemLine(
        input.quantity,
        defaults.defaultMaterialRate,
        defaults.defaultLaborRate,
        Number(catalog.weightKgPerUnit)
      );

      const sectionId = sectionIdsByDivision.get(catalog.division) ?? null;

      await tx.boqItem.create({
        data: {
          boqHeaderId: createdHeader.id,
          sectionId,
          lineNo: idx + 1,
          catalogId: catalog.id,
          itemName: catalog.name,
          unit: catalog.unit,
          quantity: input.quantity,
          materialUnitRate: calc.materialUnitRate,
          laborUnitRate: calc.laborUnitRate,
          defaultMaterialRate: defaults.defaultMaterialRate,
          defaultLaborRate: defaults.defaultLaborRate,
          isManuallyEdited: false,
          unitRateApplied: calc.unitRateApplied,
          totalCost: calc.totalCost,
          notes: input.notes ?? null,
        },
      });
    }

    await recomputeBoqTotalsInTx(tx, createdHeader.id);

    await tx.auditLog.create({
      data: {
        projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'BOQ_CREATED',
        entityType: 'BoqHeader',
        entityId: createdHeader.id,
        metadata: {
          title,
          itemCount: items.length,
        },
      },
    });

    return tx.boqHeader.findUniqueOrThrow({
      where: { id: createdHeader.id },
      include: BOQ_FULL_INCLUDE,
    });
  });

  const baseRegion = await prisma.region.findUnique({ where: { code: 'BANTEN-CIKANDE' } });
  return NextResponse.json({ boq: serializeBoqHeader(boq, baseRegion) }, { status: 201 });
}
