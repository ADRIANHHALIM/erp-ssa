import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { BOQ_FULL_INCLUDE, serializeBoqHeader } from '@/lib/boqSerializer';
import { buildMasterBoqPdfBundle } from '@/lib/boqPdf';

export async function GET(
  request: NextRequest,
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
  const { searchParams } = new URL(request.url);
  const allowDraft = searchParams.get('allowDraft') === 'true';

  const boq = await prisma.boqHeader.findUnique({
    where: { id },
    include: BOQ_FULL_INCLUDE,
  });

  if (!boq) {
    return NextResponse.json({ error: 'BoQ not found' }, { status: 404 });
  }

  const serialized = serializeBoqHeader(boq, null);

  if (!allowDraft && !serialized.readyForMerge) {
    return NextResponse.json(
      {
        error:
          'All 4 BoQ divisions must be APPROVED before merging Final Master PDF (use ?allowDraft=true for draft preview).',
      },
      { status: 409 }
    );
  }

  const bundle = buildMasterBoqPdfBundle({
    boqId: serialized.id,
    version: serialized.version,
    title: serialized.title,
    status: serialized.status,
    projectCode: boq.project.code,
    projectName: boq.project.name,
    clientName: boq.project.clientName,
    siteAddress: boq.project.siteAddress,
    regionCode: boq.region.code,
    regionName: boq.region.name,
    materialIndex: Number(boq.region.materialIndex),
    laborIndex: Number(boq.region.laborIndex),
    mobilizationCostPerTon: Number(boq.region.mobilizationCostPerTon),
    priceSourceRef: boq.region.priceSourceRef,
    subtotalDirect: serialized.subtotalDirect,
    mobilizationTotal: serialized.mobilizationTotal,
    grandTotal: serialized.grandTotal,
    ohpPercent: serialized.rabSummary.ohpPercent,
    ohpAmount: serialized.rabSummary.ohpAmount,
    contingencyPercent: serialized.rabSummary.contingencyPercent,
    contingencyAmount: serialized.rabSummary.contingencyAmount,
    ppnPercent: serialized.rabSummary.ppnPercent,
    ppnAmount: serialized.rabSummary.ppnAmount,
    equipmentTotal: serialized.rabSummary.equipmentTotal,
    grandTotalWithTax: serialized.rabSummary.grandTotalWithTax,
    totalWeightTon: serialized.totalWeightTon,
    generatedBy: `${auth.session.fullName} (${auth.session.role})`,
    isDraftPreview: !serialized.readyForMerge,
    sections: serialized.sections.map((s) => ({
      division: s.division,
      assignedRole: s.assignedRole,
      status: s.status,
      subtotalMaterial: s.subtotalMaterial,
      subtotalLabor: s.subtotalLabor,
      sectionTotal: s.sectionTotal,
      submittedByName: s.submittedBy?.fullName ?? null,
      approvedByName: s.approvedBy?.fullName ?? null,
      reviewNotes: s.reviewNotes ?? null,
      items: s.items.map((it) => ({
        lineNo: it.lineNo,
        itemName: it.itemName,
        unit: it.unit,
        quantity: it.quantity,
        materialUnitRate: it.materialUnitRate,
        laborUnitRate: it.laborUnitRate,
        totalCost: it.totalCost,
        isManuallyEdited: it.isManuallyEdited,
        overrideReason: it.overrideReason,
      })),
    })),
  });

  const filename = `PT-SSA-Master-BoQ-${boq.project.code}-v${boq.version}${
    serialized.readyForMerge ? '' : '-DRAFT'
  }.pdf`;

  const stirlingBase = (process.env.STIRLING_PDF_URL || 'http://stirling-pdf:8080').replace(/\/$/, '');

  try {
    const form = new FormData();
    for (const part of bundle.parts) {
      form.append(
        'fileInput',
        new Blob([new Uint8Array(part.buffer)], { type: 'application/pdf' }),
        part.filename
      );
    }
    form.append('sortType', 'orderProvided');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const stirlingRes = await fetch(`${stirlingBase}/api/v1/general/merge-pdfs`, {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (stirlingRes.ok) {
      const mergedBuffer = Buffer.from(await stirlingRes.arrayBuffer());
      await prisma.auditLog.create({
        data: {
          projectId: boq.projectId,
          actorId: auth.session.sub,
          actorRole: auth.session.role,
          action: 'BOQ_MASTER_PDF_MERGED',
          entityType: 'BoqHeader',
          entityId: boq.id,
          metadata: { mergedBy: 'stirling-pdf', allowDraft, partCount: bundle.parts.length },
        },
      });

      return new NextResponse(mergedBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'X-SSA-PDF-Merged-By': 'stirling-pdf',
        },
      });
    }
    console.warn(`Stirling-PDF merge returned HTTP ${stirlingRes.status}, using local fallback.`);
  } catch (err) {
    console.warn(
      'Stirling-PDF unreachable for merge, serving local combined PDF fallback:',
      err instanceof Error ? err.message : err
    );
  }

  await prisma.auditLog.create({
    data: {
      projectId: boq.projectId,
      actorId: auth.session.sub,
      actorRole: auth.session.role,
      action: 'BOQ_MASTER_PDF_MERGED',
      entityType: 'BoqHeader',
      entityId: boq.id,
      metadata: { mergedBy: 'local-fallback', allowDraft, partCount: bundle.parts.length },
    },
  });

  return new NextResponse(new Uint8Array(bundle.fallbackMergedPdf), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'X-SSA-PDF-Merged-By': 'local-fallback',
    },
  });
}
