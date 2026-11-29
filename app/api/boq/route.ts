import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { calculateBoqItemPrice, calculateBoqTotals, compareAgainstBaseRegion } from '@/lib/boqPricing';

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
    .min(1),
});

export async function GET(request: NextRequest) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('projectId');

  const [boqs, baseRegion] = await Promise.all([
    prisma.boqHeader.findMany({
      where: projectId ? { projectId } : undefined,
      orderBy: { createdAt: 'desc' },
      include: {
        region: true,
        project: {
          select: { id: true, code: true, name: true },
        },
        createdBy: {
          select: { id: true, fullName: true, role: true },
        },
        approvedBy: {
          select: { id: true, fullName: true, role: true },
        },
        items: {
          include: {
            catalog: true,
          },
          orderBy: { itemName: 'asc' },
        },
      },
    }),
    prisma.region.findUnique({
      where: { code: 'BANTEN-CIKANDE' },
    }),
  ]);

  const enriched = boqs.map((boq) => {
    let totalWeightTon = 0;
    const itemsInput = boq.items.map((item) => {
      const weightKg = item.catalog ? Number(item.catalog.weightKgPerUnit) : 0;
      totalWeightTon += (Number(item.quantity) * weightKg) / 1000;
      return {
        quantity: Number(item.quantity),
        catalog: {
          baseMaterialRate: item.catalog ? Number(item.catalog.baseMaterialRate) : 0,
          baseLaborRate: item.catalog ? Number(item.catalog.baseLaborRate) : 0,
          baseEquipmentRate: item.catalog ? Number(item.catalog.baseEquipmentRate) : 0,
          weightKgPerUnit: weightKg,
        },
      };
    });

    const targetRegionParams = {
      laborIndex: Number(boq.region.laborIndex),
      materialIndex: Number(boq.region.materialIndex),
      mobilizationCostPerTon: Number(boq.region.mobilizationCostPerTon),
    };

    const comparison = baseRegion
      ? compareAgainstBaseRegion(itemsInput, targetRegionParams, {
          laborIndex: Number(baseRegion.laborIndex),
          materialIndex: Number(baseRegion.materialIndex),
          mobilizationCostPerTon: Number(baseRegion.mobilizationCostPerTon),
        })
      : null;

    return {
      ...boq,
      region: {
        ...boq.region,
        ...targetRegionParams,
      },
      subtotalDirect: Number(boq.subtotalDirect),
      mobilizationTotal: Number(boq.mobilizationTotal),
      grandTotal: Number(boq.grandTotal),
      totalWeightTon: Number(totalWeightTon.toFixed(3)),
      comparison,
      items: boq.items.map((it) => ({
        ...it,
        quantity: Number(it.quantity),
        unitRateApplied: Number(it.unitRateApplied),
        totalCost: Number(it.totalCost),
        weightTon: it.catalog
          ? Number(((Number(it.quantity) * Number(it.catalog.weightKgPerUnit)) / 1000).toFixed(3))
          : 0,
      })),
    };
  });

  return NextResponse.json({ boqs: enriched });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiSession(['ESTIMATOR', 'ENGINEER', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = createBoqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid BoQ payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const { projectId, regionId, title, items } = parsed.data;

  const [project, region, catalogItems] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId } }),
    prisma.region.findUnique({ where: { id: regionId } }),
    prisma.materialCatalog.findMany({
      where: { id: { in: items.map((i) => i.catalogId) } },
    }),
  ]);

  if (!project || !region) {
    return NextResponse.json({ error: 'Project or Region not found' }, { status: 404 });
  }

  const catalogMap = new Map(catalogItems.map((c) => [c.id, c]));

  const boqItemsData = items.map((input) => {
    const catalog = catalogMap.get(input.catalogId);
    if (!catalog) throw new Error(`Catalog item ${input.catalogId} not found`);

    const calc = calculateBoqItemPrice(
      {
        baseMaterialRate: Number(catalog.baseMaterialRate),
        baseLaborRate: Number(catalog.baseLaborRate),
        baseEquipmentRate: Number(catalog.baseEquipmentRate),
        weightKgPerUnit: Number(catalog.weightKgPerUnit),
      },
      {
        laborIndex: Number(region.laborIndex),
        materialIndex: Number(region.materialIndex),
        mobilizationCostPerTon: Number(region.mobilizationCostPerTon),
      },
      input.quantity
    );

    return {
      catalogId: catalog.id,
      itemName: catalog.name,
      unit: catalog.unit,
      quantity: input.quantity,
      unitRateApplied: calc.unitRateApplied,
      totalCost: calc.totalCost,
      notes: input.notes ?? null,
      catalog,
    };
  });

  const totals = calculateBoqTotals(
    boqItemsData.map((d) => ({
      quantity: d.quantity,
      catalog: {
        baseMaterialRate: Number(d.catalog.baseMaterialRate),
        baseLaborRate: Number(d.catalog.baseLaborRate),
        baseEquipmentRate: Number(d.catalog.baseEquipmentRate),
        weightKgPerUnit: Number(d.catalog.weightKgPerUnit),
      },
    })),
    {
      laborIndex: Number(region.laborIndex),
      materialIndex: Number(region.materialIndex),
      mobilizationCostPerTon: Number(region.mobilizationCostPerTon),
    }
  );

  const boq = await prisma.$transaction(async (tx) => {
    const created = await tx.boqHeader.create({
      data: {
        projectId,
        regionId,
        title,
        status: 'DRAFT',
        subtotalDirect: totals.subtotalDirect,
        mobilizationTotal: totals.mobilizationTotal,
        grandTotal: totals.grandTotal,
        createdById: auth.session.sub,
        items: {
          create: boqItemsData.map((d) => ({
            catalogId: d.catalogId,
            itemName: d.itemName,
            unit: d.unit,
            quantity: d.quantity,
            unitRateApplied: d.unitRateApplied,
            totalCost: d.totalCost,
            notes: d.notes,
          })),
        },
      },
      include: {
        items: true,
        region: true,
      },
    });

    await tx.auditLog.create({
      data: {
        projectId,
        actorId: auth.session.sub,
        actorRole: auth.session.role,
        action: 'BOQ_CREATED',
        entityType: 'BoqHeader',
        entityId: created.id,
        metadata: {
          title,
          grandTotal: totals.grandTotal,
          itemCount: items.length,
        },
      },
    });

    return created;
  });

  return NextResponse.json({ boq }, { status: 201 });
}
