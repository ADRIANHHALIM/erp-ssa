import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { BoqDivision, DivisionSubmissionStatus, UserRole } from '@prisma/client';
import prisma from '../lib/prisma';
import { calculateBoqItemLine, calculateBoqRabSummary } from '../lib/boqPricing';
import { parseAndValidateImageDataUrl, saveAttendancePhoto } from '../lib/storage';
import { getWibDayBoundsUtc, getWibParts, getWibYear, isWibWeekend } from '../lib/worldTime';
import { seedBulkSimulation } from './seedBulkSimulation';

const MINIMAL_SEED_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64'
);

async function main() {
  const passwordHash = await bcrypt.hash('SsaDemo2026!', 10);

  const org = await prisma.organization.upsert({
    where: { code: 'PT-SSA' },
    update: { name: 'PT Sepuluh Sumber Anugerah (PT SSA)' },
    create: {
      code: 'PT-SSA',
      name: 'PT Sepuluh Sumber Anugerah (PT SSA)',
    },
  });

  const userSeeds: Array<{ email: string; fullName: string; role: UserRole }> = [
    { email: 'hr.admin@ptssa.co.id', fullName: 'Rina Kusuma', role: 'HR_ADMIN' },
    { email: 'director@ptssa.co.id', fullName: 'Ir. Wahyu Wibowo', role: 'DIRECTOR' },
    { email: 'estimator@ptssa.co.id', fullName: 'Budi Santoso', role: 'ESTIMATOR' },
    { email: 'procurement@ptssa.co.id', fullName: 'Dewi Lestari', role: 'PROCUREMENT' },
    { email: 'civil@ptssa.co.id', fullName: 'Hendra Wijaya', role: 'ENG_CIVIL' },
    { email: 'mechanical@ptssa.co.id', fullName: 'Dimas Pratama', role: 'ENG_MECHANICAL' },
    { email: 'electrical@ptssa.co.id', fullName: 'Sari Wulandari', role: 'ENG_ELECTRICAL' },
    { email: 'worker.welder@ptssa.co.id', fullName: 'Agus Pratama', role: 'WORKER' },
    { email: 'doc.control@ptssa.co.id', fullName: 'Nadia Permata', role: 'DOC_CONTROL' },
    { email: 'legal@ptssa.co.id', fullName: 'Rizky Mahendra', role: 'LEGAL' },
    { email: 'accounting@ptssa.co.id', fullName: 'Intan Puspita', role: 'ACCOUNTING' },
  ];

  const usersByEmail = new Map<string, string>();
  for (const u of userSeeds) {
    const record = await prisma.user.upsert({
      where: { email: u.email },
      update: { fullName: u.fullName, role: u.role, isActive: true },
      create: {
        organizationId: org.id,
        email: u.email,
        passwordHash,
        fullName: u.fullName,
        role: u.role,
        isActive: true,
      },
    });
    usersByEmail.set(u.email, record.id);
  }

  const regionSeeds = [
    {
      code: 'BANTEN-CIKANDE',
      name: 'Banten — Cikande Industrial Zone',
      laborIndex: 1.0,
      materialIndex: 1.0,
      mobilizationCostPerTon: 250000,
      priceSourceRef: 'HSPK Provinsi Banten 2026 + IKK BPS 99.12 + UMP Banten',
      bpsProvinceKeyword: 'banten',
      ikkValue: 99.12,
      syncSource: 'SEED_BASELINE',
      lastSyncedAt: null,
      baseNotes: 'Baseline Jabodetabek-Banten fabrication & local haulage',
    },
    {
      code: 'JATENG-BATANG',
      name: 'Jawa Tengah — Batang Power & Industrial',
      laborIndex: 0.92,
      materialIndex: 0.9548,
      mobilizationCostPerTon: 1250000,
      priceSourceRef: 'HSPK Kab. Batang 2026 + IKK BPS 95.48 + UMK Kab. Batang',
      bpsProvinceKeyword: 'jawa tengah',
      ikkValue: 95.48,
      syncSource: 'SEED_BASELINE',
      lastSyncedAt: null,
      baseNotes: 'Inter-province heavy trailer mobilization from Cikande workshop',
    },
    {
      code: 'KALTIM-BALIKPAPAN',
      name: 'Kalimantan Timur — Balikpapan / IKN Corridor',
      laborIndex: 1.28,
      materialIndex: 1.1428,
      mobilizationCostPerTon: 2850000,
      priceSourceRef: 'HSPK Kota Balikpapan / IKN 2026 + IKK BPS 114.28 + UMK Balikpapan',
      bpsProvinceKeyword: 'kalimantan timur',
      ikkValue: 114.28,
      syncSource: 'SEED_BASELINE',
      lastSyncedAt: null,
      baseNotes: 'Sea freight + LCT barge mobilization & remote site allowance',
    },
    {
      code: 'SULTENG-MOROWALI',
      name: 'Sulawesi Tengah — Morowali Industrial Park',
      laborIndex: 1.18,
      materialIndex: 1.046,
      mobilizationCostPerTon: 3400000,
      priceSourceRef: 'HSPK Prov. Sulteng 2026 + IKK BPS + UMP Sulteng',
      bpsProvinceKeyword: 'sulawesi tengah',
      ikkValue: 104.6,
      syncSource: 'SEED_BASELINE',
      lastSyncedAt: null,
      baseNotes: 'Inter-island barge freight to Morowali smelter complex & remote allowance',
    },
  ];

  const regionsByCode = new Map<string, string>();
  for (const r of regionSeeds) {
    const record = await prisma.region.upsert({
      where: { code: r.code },
      update: r,
      create: r,
    });
    regionsByCode.set(r.code, record.id);
  }

  const cikandeId = regionsByCode.get('BANTEN-CIKANDE')!;
  const batangId = regionsByCode.get('JATENG-BATANG')!;
  const balikpapanId = regionsByCode.get('KALTIM-BALIKPAPAN')!;
  const morowaliId = regionsByCode.get('SULTENG-MOROWALI')!;

  const projectSeeds = [
    {
      code: 'PRJ-SSA-2026-001',
      name: 'Workshop Fabrikasi Cikande',
      clientName: 'PT Krakatau Industrial Estate',
      regionId: cikandeId,
      siteAddress: 'Kawasan Industri Modern Cikande Kav. 14, Serang, Banten',
      siteLat: -6.2146,
      siteLng: 106.3827,
      geofenceRadiusM: 350,
      status: 'ACTIVE',
    },
    {
      code: 'PRJ-SSA-2026-002',
      name: 'PLTU Batang Unit 2 — Struktur & Piping',
      clientName: 'PT Bhimasena Power Indonesia',
      regionId: batangId,
      siteAddress: 'Jl. Raya Ujungnegoro KM 5, Kab. Batang, Jawa Tengah',
      siteLat: -6.9125,
      siteLng: 109.7614,
      geofenceRadiusM: 800,
      status: 'ACTIVE',
    },
    {
      code: 'PRJ-SSA-2026-003',
      name: 'Kilang Balikpapan RDMP — Tank Farm & Pipe Rack',
      clientName: 'PT Kilang Pertamina Balikpapan',
      regionId: balikpapanId,
      siteAddress: 'Jl. Yos Sudarso, Balikpapan Barat, Kalimantan Timur',
      siteLat: -1.2589,
      siteLng: 116.8294,
      geofenceRadiusM: 600,
      status: 'ACTIVE',
    },
    {
      code: 'PRJ-SSA-2026-004',
      name: 'Smelter Nikel Morowali — Overhead Crane & Substation',
      clientName: 'PT Indonesia Morowali Industrial Park',
      regionId: morowaliId,
      siteAddress: 'Kawasan Industri IMIP Bahodopi, Morowali, Sulawesi Tengah',
      siteLat: -2.8261,
      siteLng: 122.1592,
      geofenceRadiusM: 1200,
      status: 'ACTIVE',
    },
  ];

  const projectsByCode = new Map<string, string>();
  for (const p of projectSeeds) {
    const record = await prisma.project.upsert({
      where: { code: p.code },
      update: p,
      create: p,
    });
    projectsByCode.set(p.code, record.id);
  }

  const catalogSeeds: Array<{
    code: string;
    name: string;
    division: BoqDivision;
    category: string;
    unit: string;
    baseMaterialRate: number;
    baseLaborRate: number;
    baseEquipmentRate: number;
    weightKgPerUnit: number;
  }> = [
    {
      code: 'MAT-STR-WF300',
      name: 'Fabrikasi & Erection Baja WF 300x150x6.5x9 (SS400)',
      division: 'CIVIL_STRUCTURAL',
      category: 'Structural Steel',
      unit: 'kg',
      baseMaterialRate: 17500,
      baseLaborRate: 4200,
      baseEquipmentRate: 0,
      weightKgPerUnit: 1,
    },
    {
      code: 'MAT-STR-HTBA325',
      name: 'Plat Sambung & Baut HTB A325',
      division: 'CIVIL_STRUCTURAL',
      category: 'Connection & Fastener',
      unit: 'kg',
      baseMaterialRate: 24500,
      baseLaborRate: 4500,
      baseEquipmentRate: 0,
      weightKgPerUnit: 1,
    },
    {
      code: 'MAT-COAT-SA25',
      name: 'Sandblasting SA 2.5 & Epoxy Coating',
      division: 'CIVIL_STRUCTURAL',
      category: 'Surface Protection',
      unit: 'm2',
      baseMaterialRate: 105000,
      baseLaborRate: 48000,
      baseEquipmentRate: 0,
      weightKgPerUnit: 0.8,
    },
    {
      code: 'CIV-FND-K350',
      name: 'Pondasi Beton Bertulang K-350 + Bekisting',
      division: 'CIVIL_STRUCTURAL',
      category: 'Civil Substructure',
      unit: 'm3',
      baseMaterialRate: 1450000,
      baseLaborRate: 420000,
      baseEquipmentRate: 0,
      weightKgPerUnit: 2400,
    },
    {
      code: 'MAT-ANC-M24',
      name: 'Anchor Bolt M24 (Grade 8.8 + Nut/Washer)',
      division: 'CIVIL_STRUCTURAL',
      category: 'Anchor & Embeds',
      unit: 'pcs',
      baseMaterialRate: 148000,
      baseLaborRate: 28000,
      baseEquipmentRate: 0,
      weightKgPerUnit: 4.2,
    },
    {
      code: 'EQP-EREC-CR50T',
      name: 'Erection & Rigging Mobile Crane 50T + Operator Crew',
      division: 'MECHANICAL_PIPING',
      category: 'Heavy Erection',
      unit: 'ton',
      baseMaterialRate: 2400000,
      baseLaborRate: 1850000,
      baseEquipmentRate: 0,
      weightKgPerUnit: 1000,
    },
    {
      code: 'MEC-PIP-CS6',
      name: 'Instalasi Piping Carbon Steel Sch 40 Dia. 6"',
      division: 'MECHANICAL_PIPING',
      category: 'Process Piping',
      unit: 'm',
      baseMaterialRate: 685000,
      baseLaborRate: 295000,
      baseEquipmentRate: 0,
      weightKgPerUnit: 28.26,
    },
    {
      code: 'MEC-OVH-10T',
      name: 'Instalasi & Commissioning Overhead Crane 10T',
      division: 'MECHANICAL_PIPING',
      category: 'Mechanical Equipment',
      unit: 'unit',
      baseMaterialRate: 145000000,
      baseLaborRate: 28500000,
      baseEquipmentRate: 0,
      weightKgPerUnit: 3200,
    },
    {
      code: 'ELC-PNL-LVMDP',
      name: 'Pengadaan & Terminasi Panel LVMDP 800A',
      division: 'ELECTRICAL_INSTRUMENT',
      category: 'Power Distribution',
      unit: 'unit',
      baseMaterialRate: 78000000,
      baseLaborRate: 12500000,
      baseEquipmentRate: 0,
      weightKgPerUnit: 450,
    },
    {
      code: 'ELC-CBL-NYFGBY',
      name: 'Tarik Kabel Power NYFGBY 4x95mm2 + Cable Tray',
      division: 'ELECTRICAL_INSTRUMENT',
      category: 'Power Cabling',
      unit: 'm',
      baseMaterialRate: 540000,
      baseLaborRate: 115000,
      baseEquipmentRate: 0,
      weightKgPerUnit: 6.5,
    },
    {
      code: 'ELC-GRD-LIGHT',
      name: 'Sistem Grounding, Penangkal Petir & High-Bay LED',
      division: 'ELECTRICAL_INSTRUMENT',
      category: 'Grounding & Lighting',
      unit: 'lot',
      baseMaterialRate: 28500000,
      baseLaborRate: 9500000,
      baseEquipmentRate: 0,
      weightKgPerUnit: 120,
    },
    {
      code: 'HSE-DIR-SITE',
      name: 'Direksi Keet, Gudang Material & Pagar Proyek',
      division: 'HSE_PRELIMINARIES',
      category: 'Site Preliminaries',
      unit: 'ls',
      baseMaterialRate: 42000000,
      baseLaborRate: 16500000,
      baseEquipmentRate: 0,
      weightKgPerUnit: 0,
    },
    {
      code: 'HSE-K3-SMK3',
      name: 'Perlengkapan K3/APD, Inspeksi Scaffolding & APAR',
      division: 'HSE_PRELIMINARIES',
      category: 'HSE & Safety',
      unit: 'ls',
      baseMaterialRate: 26000000,
      baseLaborRate: 11000000,
      baseEquipmentRate: 0,
      weightKgPerUnit: 0,
    },
    {
      code: 'HSE-NDT-DOC',
      name: 'As-Built Drawing, NDT Ultrasonic Inspection & QA',
      division: 'HSE_PRELIMINARIES',
      category: 'QA/QC Documentation',
      unit: 'ls',
      baseMaterialRate: 18000000,
      baseLaborRate: 14500000,
      baseEquipmentRate: 0,
      weightKgPerUnit: 0,
    },
  ];

  const catalogByCode = new Map<string, (typeof catalogSeeds)[number] & { id: string }>();
  for (const c of catalogSeeds) {
    const record = await prisma.materialCatalog.upsert({
      where: { code: c.code },
      update: c,
      create: c,
    });
    catalogByCode.set(c.code, { ...c, id: record.id });
  }

  const cikandeProjectId = projectsByCode.get('PRJ-SSA-2026-001')!;
  const batangProjectId = projectsByCode.get('PRJ-SSA-2026-002')!;
  const balikpapanProjectId = projectsByCode.get('PRJ-SSA-2026-003')!;
  const morowaliProjectId = projectsByCode.get('PRJ-SSA-2026-004')!;

  const estimatorId = usersByEmail.get('estimator@ptssa.co.id')!;
  const hrAdminId = usersByEmail.get('hr.admin@ptssa.co.id')!;
  const civilId = usersByEmail.get('civil@ptssa.co.id')!;
  const mechId = usersByEmail.get('mechanical@ptssa.co.id')!;
  const elecId = usersByEmail.get('electrical@ptssa.co.id')!;

  type SectionSpec = {
    division: BoqDivision;
    assignedRole: UserRole;
    status: DivisionSubmissionStatus;
    submittedById?: string;
    submittedAt?: Date;
    approvedById?: string;
    approvedAt?: Date;
    reviewNotes?: string;
    items: Array<{
      code: string;
      qty: number;
      overrideMatRate?: number;
      overrideLabRate?: number;
      overrideReason?: string;
      notes?: string;
    }>;
  };

  async function seedBoqPackage(params: {
    projectId: string;
    regionId: string;
    title: string;
    boqStatus: 'DRAFT' | 'APPROVED';
    laborIdx: number;
    matIdx: number;
    mobPerTon: number;
    sectionSpecs: SectionSpec[];
  }) {
    let boqHeader = await prisma.boqHeader.findFirst({
      where: { projectId: params.projectId, version: 1 },
    });

    const existingSectionCount = boqHeader
      ? await prisma.boqDivisionSection.count({ where: { boqHeaderId: boqHeader.id } })
      : 0;

    if (boqHeader && existingSectionCount >= 4) {
      if (Number(boqHeader.grandTotalWithTax) === 0) {
        const existingItems = await prisma.boqItem.findMany({
          where: { boqHeaderId: boqHeader.id },
          include: { catalog: true },
        });
        for (const it of existingItems) {
          const eqRate = Math.round(Number(it.catalog?.baseEquipmentRate ?? 0));
          const calc = calculateBoqItemLine(
            Number(it.quantity),
            Number(it.materialUnitRate),
            Number(it.laborUnitRate),
            Number(it.catalog?.weightKgPerUnit ?? 0),
            eqRate
          );
          await prisma.boqItem.update({
            where: { id: it.id },
            data: {
              equipmentUnitRate: calc.equipmentUnitRate,
              equipmentTotal: calc.equipmentTotal,
              unitRateApplied: calc.unitRateApplied,
              totalCost: calc.totalCost,
            },
          });
        }
        const refreshed = await prisma.boqItem.findMany({
          where: { boqHeaderId: boqHeader.id },
          include: { section: { select: { division: true } }, catalog: { select: { division: true } } },
        });
        const rab = calculateBoqRabSummary(
          refreshed.map((it) => ({
            division: it.section?.division ?? it.catalog?.division,
            quantity: Number(it.quantity),
            materialUnitRate: Number(it.materialUnitRate),
            laborUnitRate: Number(it.laborUnitRate),
            equipmentUnitRate: Number(it.equipmentUnitRate),
            equipmentTotal: Number(it.equipmentTotal),
            totalCost: Number(it.totalCost),
          })),
          {
            mobilizationTotal: Number(boqHeader.mobilizationTotal),
            ohpPercent: Number(boqHeader.ohpPercent),
            contingencyPercent: Number(boqHeader.contingencyPercent),
            ppnPercent: Number(boqHeader.ppnPercent),
          }
        );
        await prisma.boqHeader.update({
          where: { id: boqHeader.id },
          data: {
            subtotalDirect: rab.directCostTotal + (rab.indirectCostTotal - rab.mobilizationTotal),
            grandTotal: rab.subtotalBeforeOverhead,
            directCostTotal: rab.directCostTotal,
            indirectCostTotal: rab.indirectCostTotal,
            equipmentTotal: rab.equipmentTotal,
            grandTotalWithTax: rab.grandTotalWithTax,
          },
        });
      }
      return;
    }

    if (!boqHeader) {
      boqHeader = await prisma.boqHeader.create({
        data: {
          projectId: params.projectId,
          version: 1,
          title: params.title,
          status: params.boqStatus,
          regionId: params.regionId,
          subtotalDirect: 0,
          mobilizationTotal: 0,
          grandTotal: 0,
          createdById: estimatorId,
        },
      });
    } else {
      await prisma.boqItem.deleteMany({ where: { boqHeaderId: boqHeader.id } });
    }

    let totalDirect = 0;
    let totalWeightKg = 0;

    for (const sec of params.sectionSpecs) {
      let secMat = 0;
      let secLab = 0;
      let secTotal = 0;

      const itemsToCreate = sec.items.map((spec, idx) => {
        const cat = catalogByCode.get(spec.code)!;
        const defaultMat = Math.round(cat.baseMaterialRate * params.matIdx);
        const defaultLab = Math.round(cat.baseLaborRate * params.laborIdx);
        const matRate = spec.overrideMatRate ?? defaultMat;
        const labRate = spec.overrideLabRate ?? defaultLab;
        const eqRate = Math.round(Number(cat.baseEquipmentRate) || 0);
        const calc = calculateBoqItemLine(spec.qty, matRate, labRate, cat.weightKgPerUnit, eqRate);

        secMat += calc.subtotalMaterial;
        secLab += calc.subtotalLabor;
        secTotal += calc.totalCost;
        totalDirect += calc.totalCost;
        totalWeightKg += spec.qty * cat.weightKgPerUnit;

        return {
          boqHeaderId: boqHeader!.id,
          lineNo: idx + 1,
          catalogId: cat.id,
          itemName: cat.name,
          unit: cat.unit,
          quantity: spec.qty,
          materialUnitRate: matRate,
          laborUnitRate: labRate,
          equipmentUnitRate: calc.equipmentUnitRate,
          equipmentTotal: calc.equipmentTotal,
          defaultMaterialRate: defaultMat,
          defaultLaborRate: defaultLab,
          isManuallyEdited: spec.overrideMatRate !== undefined || spec.overrideLabRate !== undefined,
          overrideReason: spec.overrideReason ?? null,
          unitRateApplied: calc.unitRateApplied,
          totalCost: calc.totalCost,
          notes: spec.notes ?? null,
        };
      });

      const createdSection = await prisma.boqDivisionSection.create({
        data: {
          boqHeaderId: boqHeader.id,
          division: sec.division,
          assignedRole: sec.assignedRole,
          status: sec.status,
          subtotalMaterial: secMat,
          subtotalLabor: secLab,
          sectionTotal: secTotal,
          submittedById: sec.submittedById ?? null,
          submittedAt: sec.submittedAt ?? null,
          approvedById: sec.approvedById ?? null,
          approvedAt: sec.approvedAt ?? null,
          reviewNotes: sec.reviewNotes ?? null,
        },
      });

      if (itemsToCreate.length > 0) {
        await prisma.boqItem.createMany({
          data: itemsToCreate.map((item) => ({
            ...item,
            sectionId: createdSection.id,
          })),
        });
      }
    }

    const mobilizationTotal = Math.round((totalWeightKg / 1000) * params.mobPerTon);
    const grandTotal = totalDirect + mobilizationTotal;

    const createdItems = await prisma.boqItem.findMany({
      where: { boqHeaderId: boqHeader.id },
      include: { section: { select: { division: true } } },
    });
    const rab = calculateBoqRabSummary(
      createdItems.map((it) => ({
        division: it.section?.division,
        quantity: Number(it.quantity),
        materialUnitRate: Number(it.materialUnitRate),
        laborUnitRate: Number(it.laborUnitRate),
        equipmentUnitRate: Number(it.equipmentUnitRate),
        equipmentTotal: Number(it.equipmentTotal),
        totalCost: Number(it.totalCost),
      })),
      {
        mobilizationTotal,
        ohpPercent: Number(boqHeader.ohpPercent),
        contingencyPercent: Number(boqHeader.contingencyPercent),
        ppnPercent: Number(boqHeader.ppnPercent),
      }
    );

    await prisma.boqHeader.update({
      where: { id: boqHeader.id },
      data: {
        subtotalDirect: totalDirect,
        mobilizationTotal,
        grandTotal,
        directCostTotal: rab.directCostTotal,
        indirectCostTotal: rab.indirectCostTotal,
        equipmentTotal: rab.equipmentTotal,
        grandTotalWithTax: rab.grandTotalWithTax,
      },
    });
  }

  // PRJ-001: All 4 sections APPROVED (ready for immediate Full Master BoQ PDF merge test)
  await seedBoqPackage({
    projectId: cikandeProjectId,
    regionId: cikandeId,
    title: 'Master BoQ — Ekspansi Bay Fabrikasi Workshop Cikande',
    boqStatus: 'APPROVED',
    laborIdx: 1.0,
    matIdx: 1.0,
    mobPerTon: 250000,
    sectionSpecs: [
      {
        division: 'CIVIL_STRUCTURAL',
        assignedRole: 'ENG_CIVIL',
        status: 'APPROVED',
        submittedById: civilId,
        submittedAt: new Date(Date.now() - 72 * 3600 * 1000),
        approvedById: hrAdminId,
        approvedAt: new Date(Date.now() - 48 * 3600 * 1000),
        reviewNotes: 'Approved for workshop fabrication release.',
        items: [
          { code: 'MAT-STR-WF300', qty: 24000, notes: 'Portal frame bay 1-4' },
          { code: 'MAT-STR-HTBA325', qty: 2100, notes: 'Splice & haunch bolts' },
        ],
      },
      {
        division: 'MECHANICAL_PIPING',
        assignedRole: 'ENG_MECHANICAL',
        status: 'APPROVED',
        submittedById: mechId,
        submittedAt: new Date(Date.now() - 70 * 3600 * 1000),
        approvedById: hrAdminId,
        approvedAt: new Date(Date.now() - 46 * 3600 * 1000),
        reviewNotes: 'Crane erection & compressed air line approved.',
        items: [
          { code: 'EQP-EREC-CR50T', qty: 18, notes: 'Crane erection gantry bay' },
          { code: 'MEC-PIP-CS6', qty: 140, notes: 'Workshop compressed air header' },
        ],
      },
      {
        division: 'ELECTRICAL_INSTRUMENT',
        assignedRole: 'ENG_ELECTRICAL',
        status: 'APPROVED',
        submittedById: elecId,
        submittedAt: new Date(Date.now() - 68 * 3600 * 1000),
        approvedById: hrAdminId,
        approvedAt: new Date(Date.now() - 44 * 3600 * 1000),
        reviewNotes: 'LVMDP & high-bay lighting approved.',
        items: [
          { code: 'ELC-PNL-LVMDP', qty: 1, notes: 'Main workshop panel' },
          { code: 'ELC-GRD-LIGHT', qty: 1, notes: 'High-bay LED & grounding' },
        ],
      },
      {
        division: 'HSE_PRELIMINARIES',
        assignedRole: 'HR_ADMIN',
        status: 'APPROVED',
        submittedById: hrAdminId,
        submittedAt: new Date(Date.now() - 64 * 3600 * 1000),
        approvedById: hrAdminId,
        approvedAt: new Date(Date.now() - 42 * 3600 * 1000),
        reviewNotes: 'HSE & QA/QC package verified.',
        items: [{ code: 'HSE-K3-SMK3', qty: 1, notes: 'APD & scaffolding inspection' }],
      },
    ],
  });

  // PRJ-002: Mixed statuses (APPROVED w/ HITL edit, SUBMITTED, DRAFT, NOT_STARTED)
  await seedBoqPackage({
    projectId: batangProjectId,
    regionId: batangId,
    title: 'BoQ Pekerjaan Struktur Baja & MEP — PLTU Batang Unit 2',
    boqStatus: 'DRAFT',
    laborIdx: 0.92,
    matIdx: 0.9548,
    mobPerTon: 1250000,
    sectionSpecs: [
      {
        division: 'CIVIL_STRUCTURAL',
        assignedRole: 'ENG_CIVIL',
        status: 'APPROVED',
        submittedById: civilId,
        submittedAt: new Date(Date.now() - 48 * 3600 * 1000),
        approvedById: hrAdminId,
        approvedAt: new Date(Date.now() - 24 * 3600 * 1000),
        reviewNotes: 'Volume pondasi & WF sesuai drawing REV-02. Override material disetujui.',
        items: [
          {
            code: 'MAT-STR-WF300',
            qty: 42000,
            overrideMatRate: 19200,
            overrideReason: 'Penyesuaian harga mill certificate SS400 Grade A pengiriman Batang',
            notes: 'Main column & roof truss grid A-F',
          },
          { code: 'MAT-STR-HTBA325', qty: 3800, notes: 'Gusset plate & end-plate splice' },
          { code: 'CIV-FND-K350', qty: 165, notes: 'Pedestal beton bay turbin & anchor grouting' },
        ],
      },
      {
        division: 'MECHANICAL_PIPING',
        assignedRole: 'ENG_MECHANICAL',
        status: 'SUBMITTED',
        submittedById: mechId,
        submittedAt: new Date(Date.now() - 8 * 3600 * 1000),
        items: [
          { code: 'EQP-EREC-CR50T', qty: 45.8, notes: 'Lifting truss bay & gantry girder' },
          { code: 'MEC-PIP-CS6', qty: 320, notes: 'Cooling water header & fire hydrant line' },
        ],
      },
      {
        division: 'ELECTRICAL_INSTRUMENT',
        assignedRole: 'ENG_ELECTRICAL',
        status: 'DRAFT',
        items: [
          {
            code: 'ELC-PNL-LVMDP',
            qty: 2,
            notes: 'Panel distribusi utama bay 2 (masih finalisasi kabel feeder)',
          },
        ],
      },
      {
        division: 'HSE_PRELIMINARIES',
        assignedRole: 'HR_ADMIN',
        status: 'NOT_STARTED',
        items: [],
      },
    ],
  });

  // PRJ-003: Heavy steel tonnage & Balikpapan mobilization to trigger HIGH mobilization anomaly in AI Audit
  await seedBoqPackage({
    projectId: balikpapanProjectId,
    regionId: balikpapanId,
    title: 'BoQ Tank Farm & Pipe Rack — Kilang Balikpapan RDMP',
    boqStatus: 'DRAFT',
    laborIdx: 1.28,
    matIdx: 1.1428,
    mobPerTon: 2850000,
    sectionSpecs: [
      {
        division: 'CIVIL_STRUCTURAL',
        assignedRole: 'ENG_CIVIL',
        status: 'SUBMITTED',
        submittedById: civilId,
        submittedAt: new Date(Date.now() - 12 * 3600 * 1000),
        items: [
          { code: 'MAT-STR-WF300', qty: 185000, notes: 'Heavy pipe rack & tank farm platform' },
          { code: 'MAT-STR-HTBA325', qty: 12000, notes: 'High-strength flange connections' },
          { code: 'CIV-FND-K350', qty: 240, notes: 'Ringwall tank foundation K-350' },
        ],
      },
      {
        division: 'MECHANICAL_PIPING',
        assignedRole: 'ENG_MECHANICAL',
        status: 'SUBMITTED',
        submittedById: mechId,
        submittedAt: new Date(Date.now() - 10 * 3600 * 1000),
        items: [
          { code: 'MEC-PIP-CS6', qty: 820, notes: 'Process piping manifold SCH 40' },
          { code: 'EQP-EREC-CR50T', qty: 65, notes: 'Heavy lifting pipe rack modules' },
        ],
      },
      {
        division: 'ELECTRICAL_INSTRUMENT',
        assignedRole: 'ENG_ELECTRICAL',
        status: 'DRAFT',
        items: [{ code: 'ELC-PNL-LVMDP', qty: 4, notes: 'Substation & MCC panel Balikpapan' }],
      },
      {
        division: 'HSE_PRELIMINARIES',
        assignedRole: 'HR_ADMIN',
        status: 'SUBMITTED',
        submittedById: hrAdminId,
        submittedAt: new Date(Date.now() - 6 * 3600 * 1000),
        items: [{ code: 'HSE-DIR-SITE', qty: 1, notes: 'Direksi keet & laydown yard Balikpapan' }],
      },
    ],
  });

  // PRJ-004: Includes REVISION_REQUESTED section for edit -> resubmit -> approve loop
  await seedBoqPackage({
    projectId: morowaliProjectId,
    regionId: morowaliId,
    title: 'BoQ Overhead Crane & Substation — Smelter Nikel Morowali',
    boqStatus: 'DRAFT',
    laborIdx: 1.18,
    matIdx: 1.046,
    mobPerTon: 3400000,
    sectionSpecs: [
      {
        division: 'CIVIL_STRUCTURAL',
        assignedRole: 'ENG_CIVIL',
        status: 'APPROVED',
        submittedById: civilId,
        submittedAt: new Date(Date.now() - 36 * 3600 * 1000),
        approvedById: hrAdminId,
        approvedAt: new Date(Date.now() - 18 * 3600 * 1000),
        reviewNotes: 'Runway girder & column anchor Morowali approved.',
        items: [
          { code: 'MAT-STR-WF300', qty: 58000, notes: 'Crane runway beam & column' },
          { code: 'MAT-ANC-M24', qty: 420, notes: 'Baseplate anchor bolts M24' },
        ],
      },
      {
        division: 'MECHANICAL_PIPING',
        assignedRole: 'ENG_MECHANICAL',
        status: 'REVISION_REQUESTED',
        submittedById: mechId,
        submittedAt: new Date(Date.now() - 28 * 3600 * 1000),
        reviewNotes: 'Mohon sesuaikan jam sewa crane 50T dan pastikan spesifikasi pipa pendingin smelter.',
        items: [
          { code: 'EQP-EREC-CR50T', qty: 52, notes: 'Overhead crane girder installation' },
          { code: 'MEC-PIP-CS6', qty: 260, notes: 'Furnace cooling pipe loop' },
        ],
      },
      {
        division: 'ELECTRICAL_INSTRUMENT',
        assignedRole: 'ENG_ELECTRICAL',
        status: 'SUBMITTED',
        submittedById: elecId,
        submittedAt: new Date(Date.now() - 14 * 3600 * 1000),
        items: [
          { code: 'ELC-PNL-LVMDP', qty: 3, notes: 'Smelter substation main switchboard' },
          { code: 'ELC-GRD-LIGHT', qty: 2, notes: 'Substation earthing & lightning protection' },
        ],
      },
      {
        division: 'HSE_PRELIMINARIES',
        assignedRole: 'HR_ADMIN',
        status: 'DRAFT',
        items: [{ code: 'HSE-NDT-DOC', qty: 1, notes: 'NDT ultrasonic & QA package Morowali' }],
      },
    ],
  });

  // Seed initial Rev.0 snapshot on PRJ-SSA-2026-004 MECHANICAL_PIPING (REVISION_REQUESTED)
  const morowaliBoq = await prisma.boqHeader.findFirst({
    where: { projectId: morowaliProjectId },
    include: {
      sections: {
        where: { division: 'MECHANICAL_PIPING' },
        include: { items: true },
      },
    },
  });
  const morowaliMechSection = morowaliBoq?.sections[0];
  if (morowaliBoq && morowaliMechSection) {
    const existingRev0 = await prisma.boqRevisionSnapshot.findFirst({
      where: {
        boqId: morowaliBoq.id,
        sectionId: morowaliMechSection.id,
        revisionNumber: 0,
      },
    });
    if (!existingRev0) {
      await prisma.boqRevisionSnapshot.create({
        data: {
          boqId: morowaliBoq.id,
          sectionId: morowaliMechSection.id,
          division: 'MECHANICAL_PIPING',
          revisionNumber: 0,
          label: 'Rev.0 (Initial Submission)',
          snapshotItems: morowaliMechSection.items.map((it) => ({
            id: it.id,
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
          totalBefore: Number(morowaliMechSection.sectionTotal),
          totalAfter: Number(morowaliMechSection.sectionTotal),
          reviewNotes: morowaliMechSection.reviewNotes,
          createdById: mechId,
        },
      });
    }
  }

  const supplierSeeds = [
    {
      code: 'SUP-SSA-001',
      name: 'PT Gunung Raja Paksi Tbk',
      category: 'Structural Steel Mill',
      npwp: '01.302.441.8-092.000',
      email: 'sales.epc@gunungrajapaksi.co.id',
      phone: '+62 21 8900111',
      paymentTerms: 'NET 30 / LC',
      rating: 4.8,
    },
    {
      code: 'SUP-SSA-002',
      name: 'PT Sinar Baja Fastener Indonesia',
      category: 'Bolts & Connections',
      npwp: '02.418.902.1-415.000',
      email: 'rfq@sinarbajafastener.co.id',
      phone: '+62 21 5940228',
      paymentTerms: 'NET 30',
      rating: 4.6,
    },
    {
      code: 'SUP-SSA-003',
      name: 'PT Jaya Crane & Rigging Nusantara',
      category: 'Heavy Equipment Rental',
      npwp: '03.112.774.5-054.000',
      email: 'dispatch@jayacrane.co.id',
      phone: '+62 24 7612880',
      paymentTerms: 'DP 30% / Progress',
      rating: 4.5,
    },
    {
      code: 'SUP-SSA-004',
      name: 'PT Schneider Electric Indonesia EPC',
      category: 'Electrical & Substation',
      npwp: '04.225.819.3-071.000',
      email: 'epc.id@schneider-electric.com',
      phone: '+62 21 29970800',
      paymentTerms: 'NET 45',
      rating: 4.9,
    },
    {
      code: 'SUP-SSA-005',
      name: 'PT Karya Safety Nusantara',
      category: 'Safety & HSE Equipment',
      npwp: '05.614.209.7-402.000',
      email: 'order@karyasafety.co.id',
      phone: '+62 21 55791022',
      paymentTerms: 'NET 30',
      rating: 4.7,
    },
  ];

  const suppliersByCode = new Map<string, string>();
  for (const s of supplierSeeds) {
    const record = await prisma.supplier.upsert({
      where: { code: s.code },
      update: s,
      create: s,
    });
    suppliersByCode.set(s.code, record.id);
  }

  const vendorAccounts = [
    { email: 'vendor.grp@vendor-demo.id', fullName: 'Vendor GRP', supplierCode: 'SUP-SSA-001', kycStatus: 'VERIFIED' as const },
    { email: 'vendor.sbf@vendor-demo.id', fullName: 'Vendor SBF', supplierCode: 'SUP-SSA-002', kycStatus: 'PENDING_KYC' as const },
    { email: 'vendor.schneider@vendor-demo.id', fullName: 'Vendor Schneider', supplierCode: 'SUP-SSA-004', kycStatus: 'VERIFIED' as const },
  ];
  for (const vendor of vendorAccounts) {
    const supplierId = suppliersByCode.get(vendor.supplierCode)!;
    await prisma.supplier.update({ where: { id: supplierId }, data: { kycStatus: vendor.kycStatus } });
    await prisma.user.upsert({
      where: { email: vendor.email },
      update: { fullName: vendor.fullName, role: 'VENDOR', supplierId, isActive: true },
      create: { organizationId: org.id, email: vendor.email, passwordHash, fullName: vendor.fullName, role: 'VENDOR', supplierId, isActive: true },
    });
  }

  const tenderSeeds = [
    { code: 'TND-SSA-2026-001', projectId: cikandeProjectId, title: 'Workshop Cikande Fabrication Package', clientName: 'PT Krakatau Industrial Estate', status: 'TBE_CBE_BAFO' as const, submissionDeadline: new Date(Date.now() + 14 * 86400000) },
    { code: 'TND-SSA-2026-002', projectId: batangProjectId, title: 'PLTU Batang Unit 2 Piping Package', clientName: 'PT Bhimasena Power Indonesia', status: 'AWARDED_ACTIVE' as const, submissionDeadline: new Date(Date.now() - 7 * 86400000) },
  ];
  const tenderBoq = await prisma.boqHeader.findFirst({ where: { projectId: cikandeProjectId, version: 1 }, include: { items: { orderBy: { lineNo: 'asc' } } } });
  if (!tenderBoq || tenderBoq.items.length < 2) throw new Error('Seed BoQ is required before tender bid simulation.');
  let activeInquiryId = '';
  for (const tenderSeed of tenderSeeds) {
    const { code, ...data } = tenderSeed;
    const tender = await prisma.tenderPackage.upsert({ where: { code }, update: data, create: { code, ...data, createdById: usersByEmail.get('estimator@ptssa.co.id')! } });
    if (code.endsWith('001')) {
      const inquiry = await prisma.tenderInquiry.upsert({ where: { code: `${code}-INQ-01` }, update: { boqVersionId: tenderBoq.id, closingAt: new Date(Date.now() - 3600000), status: 'CLOSED' }, create: { tenderId: tender.id, boqVersionId: tenderBoq.id, code: `${code}-INQ-01`, title: 'Fabrication and material inquiry', category: 'STEEL', negotiationMode: 'BLIND_COUNTER_OFFER', closingAt: new Date(Date.now() - 3600000), status: 'CLOSED' } });
      activeInquiryId = inquiry.id;
    }
  }
  if (!activeInquiryId) throw new Error('Active tender inquiry was not created.');
  const sampleSuppliers = [
    { code: 'SUP-SSA-001', tbeStatus: 'PASSED' as const, tbeNotes: 'Conforms to ASTM A36; complete competitive baseline.', taxMode: 'EXCLUDE_PPN' as const, missingLast: false, anomalyFirst: false, multiplier: 0.9 },
    { code: 'SUP-SSA-002', tbeStatus: 'PASSED' as const, tbeNotes: 'Technically compliant; tax included, one line requires abnormal-low review.', taxMode: 'INCLUDE_PPN' as const, missingLast: false, anomalyFirst: true, multiplier: 0.92 },
    { code: 'SUP-SSA-003', tbeStatus: 'PASSED' as const, tbeNotes: 'Technically compliant; one mandatory BoQ line not quoted.', taxMode: 'EXCLUDE_PPN' as const, missingLast: true, anomalyFirst: false, multiplier: 0.95 },
    { code: 'SUP-SSA-004', tbeStatus: 'FAILED' as const, tbeNotes: 'FAILED: offered material grade does not meet specified ASTM A36 requirement.', taxMode: 'EXCLUDE_PPN' as const, missingLast: false, anomalyFirst: false, multiplier: 0.85 },
  ];
  const boqItems = tenderBoq.items;
  const invitedSupplierIds: string[] = [];
  for (const [vendorIndex, vendor] of sampleSuppliers.entries()) {
    const supplierId = suppliersByCode.get(vendor.code)!;
    invitedSupplierIds.push(supplierId);
    const existing = await prisma.vendorBidSubmission.findUnique({ where: { inquiryId_supplierId: { inquiryId: activeInquiryId, supplierId } } });
    const submissionData = { sourceMode: 'WEB' as const, isSealed: false, tbeStatus: vendor.tbeStatus, tbeNotes: vendor.tbeNotes, paymentTerms: 'NET 30', leadTimeDays: 14 + vendorIndex, taxMode: vendor.taxMode, submittedAt: new Date(Date.now() - 2 * 86400000) };
    const submission = existing
      ? await prisma.vendorBidSubmission.update({ where: { id: existing.id }, data: submissionData })
      : await prisma.vendorBidSubmission.create({ data: { inquiryId: activeInquiryId, supplierId, ...submissionData } });
    await prisma.vendorBidLine.deleteMany({ where: { submissionId: submission.id } });
    const lineData = boqItems.map((item, index) => {
      const noQuote = vendor.missingLast && index === boqItems.length - 1;
      const abnormal = vendor.anomalyFirst && index === 0;
      const taxGross = vendor.taxMode === 'INCLUDE_PPN' ? 1.11 : 1;
      const priceMultiplier = abnormal ? 0.65 : vendor.multiplier;
      return { submissionId: submission.id, boqItemId: item.id, unitPrice: noQuote ? null : Math.round(Number(item.unitRateApplied) * priceMultiplier * taxGross), vendorQty: Number(item.quantity), vendorUnit: item.unit, conversionFactor: 1, isNoQuote: noQuote, formulaErrorFlag: false, isAbnormallyLow: abnormal };
    });
    await prisma.vendorBidLine.createMany({ data: lineData });
  }
  await prisma.vendorRfqInvite.createMany({ data: invitedSupplierIds.map((supplierId) => ({ inquiryId: activeInquiryId, supplierId })), skipDuplicates: true });
  await prisma.vendorColumnProfile.upsert({ where: { supplierId_name: { supplierId: suppliersByCode.get('SUP-SSA-001')!, name: 'Standard PT SSA RFQ' } }, update: { mappings: { itemCode: 0, description: 1, qty: 2, unit: 3, unitPrice: 4, brandSpec: 5, notes: 6 } }, create: { supplierId: suppliersByCode.get('SUP-SSA-001')!, name: 'Standard PT SSA RFQ', mappings: { itemCode: 0, description: 1, qty: 2, unit: 3, unitPrice: 4, brandSpec: 5, notes: 6 } } });
  const activeRound = await prisma.negotiationRound.upsert({ where: { inquiryId_roundNumber: { inquiryId: activeInquiryId, roundNumber: 1 } }, update: { mode: 'BLIND_COUNTER_OFFER', deadline: new Date(Date.now() + 3 * 86400000) }, create: { inquiryId: activeInquiryId, roundNumber: 1, mode: 'BLIND_COUNTER_OFFER', deadline: new Date(Date.now() + 3 * 86400000) } });
  await prisma.negotiationMessage.deleteMany({ where: { roundId: activeRound.id } });
  await prisma.negotiationMessage.createMany({ data: [
    { roundId: activeRound.id, supplierId: suppliersByCode.get('SUP-SSA-001')!, body: 'Please review the unit rates for the selected steel items and submit your best final offer by the round deadline.' },
    { roundId: activeRound.id, supplierId: suppliersByCode.get('SUP-SSA-002')!, body: 'Please confirm the unusually low line and provide a cost breakdown with your best final offer.' },
  ] });
  const historicalSeeds = [
    { itemCode: 'ASTM-A36-WF300', description: 'Baja profil WF 300', unit: 'kg', unitPrice: 24500, supplierId: suppliersByCode.get('SUP-SSA-001')!, regionCode: 'BANTEN-CIKANDE' },
    { itemCode: 'ASTM-A36-WF300', description: 'Baja profil WF 300', unit: 'kg', unitPrice: 25800, supplierId: suppliersByCode.get('SUP-SSA-002')!, regionCode: 'BANTEN-CIKANDE' },
    { itemCode: 'CRANE-50T-RENT', description: 'Sewa crawler crane 50 ton', unit: 'day', unitPrice: 18500000, supplierId: suppliersByCode.get('SUP-SSA-003')!, regionCode: 'JATENG-BATANG' },
  ];
  for (const price of historicalSeeds) {
    if (!(await prisma.historicalUnitPrice.findFirst({ where: { itemCode: price.itemCode, supplierId: price.supplierId, regionCode: price.regionCode } }))) await prisma.historicalUnitPrice.create({ data: price });
  }

  // 4 PRs spread across all 4 projects covering PO_ISSUED, EXECUTIVE_OVER_500M, STANDARD_UNDER_500M, and PENDING_APPROVAL
  const existingPr100 = await prisma.purchaseRequest.findUnique({
    where: { prNumber: 'PR-SSA-2026-100' },
  });
  if (!existingPr100) {
    await prisma.purchaseRequest.create({
      data: {
        prNumber: 'PR-SSA-2026-100',
        projectId: cikandeProjectId,
        title: 'Pengadaan Baja Profil WF 300 & Baut HTB A325 — Workshop Cikande',
        status: 'PO_ISSUED',
        totalEstimate: 540000000,
        approvalTier: 'EXECUTIVE_OVER_500M',
        approvedById: usersByEmail.get('director@ptssa.co.id')!,
        approvedAt: new Date(Date.now() - 48 * 3600 * 1000),
        vendorQuotes: {
          create: [
            {
              supplierId: suppliersByCode.get('SUP-SSA-001')!,
              quotedAmount: 518500000,
              leadTimeDays: 14,
              notes: 'FOB Cikande, mill certificate SNI/JIS included.',
              isSelected: true,
            },
            {
              supplierId: suppliersByCode.get('SUP-SSA-002')!,
              quotedAmount: 549200000,
              leadTimeDays: 10,
              notes: 'Express delivery batch, partial stock ready.',
              isSelected: false,
            },
          ],
        },
      },
    });
  }

  const existingPr101 = await prisma.purchaseRequest.findUnique({
    where: { prNumber: 'PR-SSA-2026-101' },
  });
  if (!existingPr101) {
    await prisma.purchaseRequest.create({
      data: {
        prNumber: 'PR-SSA-2026-101',
        projectId: batangProjectId,
        title: 'Sewa Crawler Crane 50T & Struktur Baja Bay 2 — PLTU Batang',
        status: 'OPEN_BIDDING',
        totalEstimate: 585000000,
        vendorQuotes: {
          create: [
            {
              supplierId: suppliersByCode.get('SUP-SSA-003')!,
              quotedAmount: 565000000,
              leadTimeDays: 14,
              notes: 'Executive DOA >= Rp 500 Jt (Director approval required)',
              isSelected: false,
            },
            {
              supplierId: suppliersByCode.get('SUP-SSA-001')!,
              quotedAmount: 592000000,
              leadTimeDays: 18,
              notes: 'Full rigging + operator SILO',
              isSelected: false,
            },
          ],
        },
      },
    });
  }

  const existingPr102 = await prisma.purchaseRequest.findUnique({
    where: { prNumber: 'PR-SSA-2026-102' },
  });
  if (!existingPr102) {
    await prisma.purchaseRequest.create({
      data: {
        prNumber: 'PR-SSA-2026-102',
        projectId: balikpapanProjectId,
        title: 'Pengadaan Pipa CS SCH40 & APD HSE Kilang Balikpapan',
        status: 'OPEN_BIDDING',
        totalEstimate: 315000000,
        vendorQuotes: {
          create: [
            {
              supplierId: suppliersByCode.get('SUP-SSA-002')!,
              quotedAmount: 294000000,
              leadTimeDays: 12,
              notes: 'Standard DOA < Rp 500 Jt (HR Admin or Director)',
              isSelected: false,
            },
            {
              supplierId: suppliersByCode.get('SUP-SSA-005')!,
              quotedAmount: 318000000,
              leadTimeDays: 9,
              notes: 'Includes full flame-retardant PPE bundle',
              isSelected: false,
            },
          ],
        },
      },
    });
  }

  const existingPr103 = await prisma.purchaseRequest.findUnique({
    where: { prNumber: 'PR-SSA-2026-103' },
  });
  if (!existingPr103) {
    await prisma.purchaseRequest.create({
      data: {
        prNumber: 'PR-SSA-2026-103',
        projectId: morowaliProjectId,
        title: 'Pengadaan Panel LVMDP & Grounding Substation — Smelter Morowali',
        status: 'PENDING_APPROVAL',
        totalEstimate: 445000000,
        approvalTier: 'STANDARD_UNDER_500M',
        vendorQuotes: {
          create: [
            {
              supplierId: suppliersByCode.get('SUP-SSA-004')!,
              quotedAmount: 428000000,
              leadTimeDays: 21,
              notes: 'Type-tested Schneider Blokset panel, awaiting DOA review',
              isSelected: true,
            },
            {
              supplierId: suppliersByCode.get('SUP-SSA-002')!,
              quotedAmount: 462000000,
              leadTimeDays: 25,
              notes: 'Alternative switchgear assembly',
              isSelected: false,
            },
          ],
        },
      },
    });
  }

  const employeeSeeds = [
    {
      nik: 'SSA-2020-002',
      userId: usersByEmail.get('director@ptssa.co.id') ?? null,
      fullName: 'Ir. Wahyu Wibowo',
      division: 'Management & Director',
      jobTitle: 'Project Director',
      assignedProjectId: cikandeProjectId,
      baseSalary: 38000000,
      birthDate: new Date('1978-06-18'),
      hseCertName: 'ASEAN Chartered Professional Engineer (ACPE)',
      hseCertExpiry: new Date('2028-12-31'),
      email: 'director@ptssa.co.id',
      phone: '+62 811-1000-0001',
      bankAccount: 'BCA 5220001122',
    },
    {
      nik: 'SSA-2021-001',
      userId: usersByEmail.get('hr.admin@ptssa.co.id') ?? null,
      fullName: 'Rina Kusuma',
      division: 'HR & Central Admin',
      jobTitle: 'HR & Central Admin Manager',
      assignedProjectId: cikandeProjectId,
      baseSalary: 18500000,
      birthDate: new Date('1989-04-12'),
      hseCertName: 'Ahli K3 Umum Kemnaker',
      hseCertExpiry: new Date('2027-08-30'),
      email: 'hr.admin@ptssa.co.id',
      phone: '+62 812-8801-1101',
      bankAccount: 'BCA 5220319841',
    },
    {
      nik: 'SSA-2022-014',
      userId: usersByEmail.get('estimator@ptssa.co.id') ?? null,
      fullName: 'Budi Santoso',
      division: 'Proposal & Cost Control',
      jobTitle: 'Lead Cost Estimator',
      assignedProjectId: batangProjectId,
      baseSalary: 17000000,
      birthDate: new Date('1991-07-23'),
      hseCertName: 'SKA Ahli Teknik Bangunan Gedung',
      hseCertExpiry: new Date('2027-12-15'),
      email: 'estimator@ptssa.co.id',
      phone: '+62 813-9902-2202',
      bankAccount: 'Mandiri 1330098412201',
    },
    {
      nik: 'SSA-2022-019',
      userId: usersByEmail.get('procurement@ptssa.co.id') ?? null,
      fullName: 'Dewi Lestari',
      division: 'Procurement',
      jobTitle: 'Procurement Specialist',
      assignedProjectId: balikpapanProjectId,
      baseSalary: 15000000,
      birthDate: new Date('1992-09-10'),
      hseCertName: 'Certified Procurement Specialist',
      hseCertExpiry: new Date('2027-09-30'),
      email: 'procurement@ptssa.co.id',
      phone: '+62 812-4400-3300',
      bankAccount: 'Mandiri 1330088123400',
    },
    {
      nik: 'SSA-2023-028',
      userId: usersByEmail.get('civil@ptssa.co.id') ?? null,
      fullName: 'Hendra Wijaya',
      division: 'Civil & Structural',
      jobTitle: 'Lead Structural Engineer',
      assignedProjectId: batangProjectId,
      baseSalary: 16500000,
      birthDate: new Date('1993-02-09'),
      hseCertName: 'Ahli K3 Konstruksi Muda',
      hseCertExpiry: new Date('2027-05-20'),
      email: 'civil@ptssa.co.id',
      phone: '+62 815-7703-3303',
      bankAccount: 'BNI 0844129901',
    },
    {
      nik: 'SSA-2023-041',
      userId: usersByEmail.get('mechanical@ptssa.co.id') ?? null,
      fullName: 'Dimas Pratama',
      division: 'Mechanical & Piping',
      jobTitle: 'Mechanical & Piping Engineer',
      assignedProjectId: balikpapanProjectId,
      baseSalary: 16000000,
      birthDate: new Date('1992-10-14'),
      hseCertName: 'Welding Inspector CSWIP 3.1',
      hseCertExpiry: new Date('2027-11-01'),
      email: 'mechanical@ptssa.co.id',
      phone: '+62 817-5501-4401',
      bankAccount: 'BCA 5220891120',
    },
    {
      nik: 'SSA-2023-055',
      userId: usersByEmail.get('electrical@ptssa.co.id') ?? null,
      fullName: 'Sari Wulandari',
      division: 'Electrical & Instrumentation',
      jobTitle: 'Electrical & E&I Engineer',
      assignedProjectId: morowaliProjectId,
      baseSalary: 15800000,
      birthDate: new Date('1994-03-21'),
      hseCertName: 'Ahli K3 Listrik Kemnaker',
      hseCertExpiry: new Date('2027-06-30'),
      email: 'electrical@ptssa.co.id',
      phone: '+62 818-2209-5501',
      bankAccount: 'BNI 0844991102',
    },
    {
      nik: 'SSA-2024-089',
      userId: usersByEmail.get('worker.welder@ptssa.co.id') ?? null,
      fullName: 'Agus Pratama',
      division: 'Field Operations',
      jobTitle: 'Senior Welder 6G',
      assignedProjectId: batangProjectId,
      baseSalary: 8200000,
      birthDate: new Date('1995-11-03'),
      hseCertName: 'Sertifikat Welder 6G Migas/BNSP',
      // Intentionally expired for Phase 4 HSE compliance warning demo
      hseCertExpiry: new Date('2025-11-15'),
      email: 'worker.welder@ptssa.co.id',
      phone: '+62 852-6604-4404',
      bankAccount: 'BRI 038801044920501',
    },
    {
      nik: 'SSA-2024-091',
      userId: null,
      fullName: 'Rudi Hartono',
      division: 'Field Operations',
      jobTitle: 'Steel Fitter Lead',
      assignedProjectId: cikandeProjectId,
      baseSalary: 9400000,
      birthDate: new Date('1991-05-14'),
      hseCertName: 'K3 Fabrikasi & Overhead Crane BNSP',
      hseCertExpiry: new Date('2027-10-12'),
      email: 'rudi.hartono@ptssa.co.id',
      phone: '+62 812-7710-9101',
      bankAccount: 'BCA 5220911001',
    },
    {
      nik: 'SSA-2024-092',
      userId: null,
      fullName: 'Teguh Santoso',
      division: 'Mechanical & Piping',
      jobTitle: 'Rigger & Crane Signalman',
      assignedProjectId: batangProjectId,
      baseSalary: 9100000,
      birthDate: new Date('1993-08-27'),
      hseCertName: 'SIO Rigger Kemnaker',
      hseCertExpiry: new Date('2027-07-19'),
      email: 'teguh.santoso@ptssa.co.id',
      phone: '+62 813-7710-9202',
      bankAccount: 'Mandiri 1330091202',
    },
    {
      nik: 'SSA-2024-093',
      userId: null,
      fullName: 'Fajar Nugroho',
      division: 'Mechanical & Piping',
      jobTitle: 'Piping Supervisor',
      assignedProjectId: balikpapanProjectId,
      baseSalary: 12800000,
      birthDate: new Date('1990-12-04'),
      hseCertName: 'PTW & Confined Space Supervisor',
      hseCertExpiry: new Date('2027-09-01'),
      email: 'fajar.nugroho@ptssa.co.id',
      phone: '+62 815-7710-9303',
      bankAccount: 'BNI 0844912303',
    },
    {
      nik: 'SSA-2024-094',
      userId: null,
      fullName: 'Bayu Kurniawan',
      division: 'Electrical & Instrumentation',
      jobTitle: 'High Voltage Technician',
      assignedProjectId: morowaliProjectId,
      baseSalary: 11200000,
      birthDate: new Date('1994-01-17'),
      hseCertName: 'AK3 Listrik Tegangan Tinggi',
      // EXPIRING_SOON (12 days from now)
      hseCertExpiry: new Date(Date.now() + 12 * 24 * 60 * 60 * 1000),
      email: 'bayu.kurniawan@ptssa.co.id',
      phone: '+62 818-7710-9404',
      bankAccount: 'BRI 038801094040501',
    },
  ];

  for (const emp of employeeSeeds) {
    await prisma.employee.upsert({
      where: { nik: emp.nik },
      update: emp,
      create: emp,
    });
  }

  const locationSeeds = [
    {
      code: 'LOC-HQ-JKT',
      name: 'Kantor Pusat PT SSA (Jakarta Selatan)',
      address: 'Jl. TB Simatupang Kav. 18, Jakarta Selatan',
      projectId: null,
      latitude: -6.2924,
      longitude: 106.8122,
      radiusM: 150,
      shiftStart: '08:00',
      shiftEnd: '17:00',
      lateToleranceM: 15,
      isActive: true,
    },
    {
      code: 'LOC-SITE-CIKANDE',
      name: 'Workshop Fabrikasi Cikande (Site 01)',
      address: 'Kawasan Industri Modern Cikande, Serang, Banten',
      projectId: cikandeProjectId,
      latitude: -6.2146,
      longitude: 106.3827,
      radiusM: 350,
      shiftStart: '08:00',
      shiftEnd: '17:00',
      lateToleranceM: 15,
      isActive: true,
    },
    {
      code: 'LOC-SITE-BATANG',
      name: 'PLTU Batang Unit 2 (Site 02)',
      address: 'Kawasan Industri Terpadu Batang, Jawa Tengah',
      projectId: batangProjectId,
      latitude: -6.9126,
      longitude: 109.7615,
      radiusM: 800,
      shiftStart: '08:00',
      shiftEnd: '17:00',
      lateToleranceM: 15,
      isActive: true,
    },
    {
      code: 'LOC-SITE-BALIKPAPAN',
      name: 'Kilang Balikpapan RDMP (Site 03)',
      address: 'Area RDMP Kilang Pertamina, Balikpapan, Kaltim',
      projectId: balikpapanProjectId,
      latitude: -1.2494,
      longitude: 116.8278,
      radiusM: 600,
      shiftStart: '08:00',
      shiftEnd: '17:00',
      lateToleranceM: 15,
      hseGatePolicy: 'BLOCK_CHECK_IN',
      isActive: true,
    },
    {
      code: 'LOC-SITE-MOROWALI',
      name: 'Smelter Nikel Morowali (Site 04)',
      address: 'Kawasan IMIP Bahodopi, Morowali, Sulteng',
      projectId: morowaliProjectId,
      latitude: -2.8169,
      longitude: 122.1597,
      radiusM: 1200,
      shiftStart: '08:00',
      shiftEnd: '17:00',
      lateToleranceM: 15,
      isActive: true,
    },
  ];

  const wibYearNow = getWibYear();
  const prevYear = wibYearNow - 1;
  const holidaySeeds = [
    // Previous calendar year (for rolling 12-month recap accuracy)
    { holidayDate: `${prevYear}-12-25`, name: `Hari Raya Natal ${prevYear}`, isNational: true },
    // Current calendar year Indonesian national holidays
    { holidayDate: `${wibYearNow}-01-01`, name: `Tahun Baru ${wibYearNow}`, isNational: true },
    { holidayDate: `${wibYearNow}-01-27`, name: 'Isra Mi’raj Nabi Muhammad SAW', isNational: true },
    { holidayDate: `${wibYearNow}-03-19`, name: 'Hari Suci Nyepi', isNational: true },
    { holidayDate: `${wibYearNow}-03-21`, name: 'Idul Fitri 1447 H (Hari 1)', isNational: true },
    { holidayDate: `${wibYearNow}-03-22`, name: 'Idul Fitri 1447 H (Hari 2)', isNational: true },
    { holidayDate: `${wibYearNow}-05-01`, name: 'Hari Buruh Internasional', isNational: true },
    { holidayDate: `${wibYearNow}-05-31`, name: 'Hari Raya Waisak', isNational: true },
    { holidayDate: `${wibYearNow}-06-01`, name: 'Hari Lahir Pancasila', isNational: true },
    { holidayDate: `${wibYearNow}-06-27`, name: 'Idul Adha 1447 H', isNational: true },
    { holidayDate: `${wibYearNow}-08-17`, name: 'Hari Kemerdekaan RI', isNational: true },
    { holidayDate: `${wibYearNow}-09-04`, name: 'Maulid Nabi Muhammad SAW', isNational: true },
    { holidayDate: `${wibYearNow}-12-25`, name: `Hari Raya Natal ${wibYearNow}`, isNational: true },
  ];

  for (const hol of holidaySeeds) {
    await prisma.publicHoliday.upsert({
      where: { holidayDate: hol.holidayDate },
      update: { name: hol.name, isNational: hol.isNational },
      create: hol,
    });
  }

  const locationByProjectId = new Map<string, { id: string; name: string }>();
  for (const loc of locationSeeds) {
    const savedLoc = await prisma.attendanceLocation.upsert({
      where: { code: loc.code },
      update: loc,
      create: loc,
    });
    if (savedLoc.projectId) {
      locationByProjectId.set(savedLoc.projectId, { id: savedLoc.id, name: savedLoc.name });
    }
  }

  const defaultLivenessDirections = {
    up: { passed: true, angle: -0.24, at: 900 },
    down: { passed: true, angle: 0.22, at: 1850 },
    left: { passed: true, angle: -0.29, at: 2700 },
    right: { passed: true, angle: 0.31, at: 3550 },
    completedMs: 3550,
  };

  const now = new Date();
  const wibParts = getWibParts(now);
  const jakartaDateStr = wibParts.isoDate;
  const { startUtc: todayStartUtc, endUtc: todayEndUtc } = getWibDayBoundsUtc(jakartaDateStr);
  const nowWibMinutes = wibParts.hour * 60 + wibParts.minute;
  const seedTodayEnabled = process.env.SEED_TODAY_ATTENDANCE !== 'false';
  const isTodayHoliday = holidaySeeds.some((h) => h.holidayDate === jakartaDateStr);

  const todayAttendanceCount = await prisma.attendanceLog.count({
    where: {
      serverTimestamp: {
        gte: todayStartUtc,
        lte: todayEndUtc,
      },
    },
  });

  if (
    todayAttendanceCount === 0 &&
    seedTodayEnabled &&
    !isWibWeekend(now) &&
    !isTodayHoliday &&
    nowWibMinutes >= 7 * 60 + 30
  ) {
    const seededEmployees = await prisma.employee.findMany({
      where: { nik: { in: ['SSA-2024-091', 'SSA-2023-028', 'SSA-2022-019', 'SSA-2023-055'] } },
      select: { id: true, nik: true, assignedProjectId: true },
    });
    const seededProjects = await prisma.project.findMany({
      where: {
        id: {
          in: [cikandeProjectId, batangProjectId, balikpapanProjectId, morowaliProjectId],
        },
      },
      select: { id: true, code: true, siteLat: true, siteLng: true },
    });
    const projectMap = new Map(seededProjects.map((p) => [p.id, p]));
    const siteTelemetry: Record<string, { minuteOffset: number; distanceM: number }> = {
      'SSA-2024-091': { minuteOffset: 462, distanceM: 18.4 }, // Cikande 07:42 WIB
      'SSA-2023-028': { minuteOffset: 475, distanceM: 42.1 }, // Batang 07:55 WIB
      'SSA-2022-019': { minuteOffset: 484, distanceM: 67.5 }, // Balikpapan 08:04 WIB
      'SSA-2023-055': { minuteOffset: 508, distanceM: 112.0 }, // Morowali 08:28 WIB (LATE)
    };

    for (const emp of seededEmployees) {
      const targetProjectId = emp.assignedProjectId ?? cikandeProjectId;
      const proj = projectMap.get(targetProjectId);
      const locMeta = locationByProjectId.get(targetProjectId);
      const telemetry = siteTelemetry[emp.nik] ?? { minuteOffset: 480, distanceM: 25.0 };
      const checkInMinute = Math.min(telemetry.minuteOffset, nowWibMinutes - 2);
      const checkInTime = new Date(todayStartUtc.getTime() + checkInMinute * 60 * 1000);
      const lateMinutes = Math.max(0, checkInMinute - (8 * 60 + 15));
      const { photoUrl } = await saveAttendancePhoto({
        projectCode: proj?.code ?? 'SSA-SITE',
        employeeNik: emp.nik,
        buffer: MINIMAL_SEED_JPEG,
        ext: 'jpg',
      });
      await prisma.attendanceLog.create({
        data: {
          employeeId: emp.id,
          projectId: targetProjectId,
          locationId: locMeta?.id ?? null,
          locationName: locMeta?.name ?? proj?.code ?? 'EPC Site',
          type: 'CLOCK_IN',
          lat: proj?.siteLat ?? -6.2146,
          lng: proj?.siteLng ?? 106.3827,
          distanceM: telemetry.distanceM,
          gpsAccuracyM: 12.5,
          withinGeofence: true,
          livenessScore: 0.96,
          livenessDirections: defaultLivenessDirections,
          shiftStatus: lateMinutes > 0 ? 'LATE' : 'ON_TIME',
          lateMinutes,
          overtimeMinutes: 0,
          hseWarning: false,
          photoUrl,
          serverTimestamp: checkInTime,
        },
      });

      // After 17:00 WIB, pair 3 of 4 shifts with CLOCK_OUT (<= now), leaving 1 genuine open shift
      if (nowWibMinutes > 17 * 60 && emp.nik !== 'SSA-2023-055') {
        const outMinute = Math.min(17 * 60 + 15, nowWibMinutes - 1);
        const checkOutTime = new Date(todayStartUtc.getTime() + outMinute * 60 * 1000);
        if (checkOutTime > checkInTime) {
          await prisma.attendanceLog.create({
            data: {
              employeeId: emp.id,
              projectId: targetProjectId,
              locationId: locMeta?.id ?? null,
              locationName: locMeta?.name ?? proj?.code ?? 'EPC Site',
              type: 'CLOCK_OUT',
              lat: proj?.siteLat ?? -6.2146,
              lng: proj?.siteLng ?? 106.3827,
              distanceM: telemetry.distanceM,
              gpsAccuracyM: 11.0,
              withinGeofence: true,
              livenessScore: 0.95,
              livenessDirections: defaultLivenessDirections,
              shiftStatus: 'ON_TIME',
              lateMinutes: 0,
              overtimeMinutes: 0,
              hseWarning: false,
              photoUrl,
              serverTimestamp: checkOutTime,
            },
          });
        }
      }
    }
  }

  // Seed a historical paired CLOCK_IN + OVERTIME CLOCK_OUT in the current month for Monthly Recap & Payroll
  const monthPrefix = jakartaDateStr.slice(0, 7);
  const firstDayOfMonth = new Date(`${monthPrefix}-01T00:00:00+07:00`);
  const prevDayStart = new Date(todayStartUtc.getTime() - 24 * 60 * 60 * 1000);
  if (prevDayStart >= firstDayOfMonth) {
    const prevDayStr = new Date(prevDayStart.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const prevStartUtc = new Date(`${prevDayStr}T00:00:00+07:00`);
    const prevEndUtc = new Date(`${prevDayStr}T23:59:59.999+07:00`);
    const prevLogsCount = await prisma.attendanceLog.count({
      where: { serverTimestamp: { gte: prevStartUtc, lte: prevEndUtc } },
    });
    if (prevLogsCount === 0) {
      const civilEmp = await prisma.employee.findUnique({
        where: { nik: 'SSA-2023-028' },
        select: { id: true, nik: true, assignedProjectId: true },
      });
      const welderEmp = await prisma.employee.findUnique({
        where: { nik: 'SSA-2024-089' },
        select: { id: true, nik: true, assignedProjectId: true },
      });
      for (const emp of [civilEmp, welderEmp].filter(Boolean) as Array<{
        id: string;
        nik: string;
        assignedProjectId: string | null;
      }>) {
        const projId = emp.assignedProjectId ?? batangProjectId;
        const locMeta = locationByProjectId.get(projId);
        const isLate = emp.nik === 'SSA-2024-089';
        const { photoUrl: inPhoto } = await saveAttendancePhoto({
          projectCode: 'PRJ-SSA-2026-002',
          employeeNik: emp.nik,
          buffer: MINIMAL_SEED_JPEG,
          ext: 'jpg',
        });
        const { photoUrl: outPhoto } = await saveAttendancePhoto({
          projectCode: 'PRJ-SSA-2026-002',
          employeeNik: emp.nik,
          buffer: MINIMAL_SEED_JPEG,
          ext: 'jpg',
        });
        await prisma.attendanceLog.createMany({
          data: [
            {
              employeeId: emp.id,
              projectId: projId,
              locationId: locMeta?.id ?? null,
              locationName: locMeta?.name ?? 'PLTU Batang Unit 2',
              type: 'CLOCK_IN',
              lat: -6.9126,
              lng: 109.7615,
              distanceM: 22.0,
              gpsAccuracyM: 10.0,
              withinGeofence: true,
              livenessScore: 0.95,
              livenessDirections: defaultLivenessDirections,
              shiftStatus: isLate ? 'LATE' : 'ON_TIME',
              lateMinutes: isLate ? 25 : 0,
              overtimeMinutes: 0,
              hseWarning: false,
              photoUrl: inPhoto,
              serverTimestamp: new Date(prevStartUtc.getTime() + (isLate ? 505 : 472) * 60 * 1000),
            },
            {
              employeeId: emp.id,
              projectId: projId,
              locationId: locMeta?.id ?? null,
              locationName: locMeta?.name ?? 'PLTU Batang Unit 2',
              type: 'CLOCK_OUT',
              lat: -6.9126,
              lng: 109.7615,
              distanceM: 19.5,
              gpsAccuracyM: 11.2,
              withinGeofence: true,
              livenessScore: 0.94,
              livenessDirections: defaultLivenessDirections,
              shiftStatus: 'OVERTIME',
              lateMinutes: 0,
              overtimeMinutes: 120,
              hseWarning: false,
              photoUrl: outPhoto,
              serverTimestamp: new Date(prevStartUtc.getTime() + 19 * 60 * 60 * 1000),
            },
          ],
        });
      }
    }
  }

  // Seed 1 PENDING AttendanceCorrection so HR sees the exception queue immediately
  const welderForCorrection = await prisma.employee.findUnique({
    where: { nik: 'SSA-2024-089' },
    select: { id: true, assignedProjectId: true },
  });
  if (welderForCorrection) {
    const existingCorr = await prisma.attendanceCorrection.count({
      where: { employeeId: welderForCorrection.id, status: 'PENDING' },
    });
    if (existingCorr === 0) {
      const targetProjId = welderForCorrection.assignedProjectId ?? batangProjectId;
      const locMeta = locationByProjectId.get(targetProjId);
      await prisma.attendanceCorrection.create({
        data: {
          employeeId: welderForCorrection.id,
          projectId: targetProjId,
          locationId: locMeta?.id ?? null,
          workDate: prevDayStart >= firstDayOfMonth ? prevDayStart : todayStartUtc,
          correctionType: 'OVERTIME_CLAIM',
          requestedOvertimeMinutes: 120,
          reason: 'Pengelasan header pipa 6G shift malam (lembur 2 jam sesuai SPK lapangan).',
          status: 'PENDING',
        },
      });
    }
  }

  // Migrate any legacy inline Base64 data:image/ rows out of PostgreSQL into persistent storage
  const legacyPhotoLogs = await prisma.attendanceLog.findMany({
    where: {
      photoUrl: { startsWith: 'data:image/' },
    },
    select: {
      id: true,
      photoUrl: true,
      employee: { select: { nik: true } },
      project: { select: { code: true } },
    },
  });

  for (const legacy of legacyPhotoLogs) {
    if (!legacy.photoUrl) continue;
    let buffer: Buffer = MINIMAL_SEED_JPEG;
    let ext: 'jpg' | 'png' = 'jpg';
    try {
      const parsed = parseAndValidateImageDataUrl(legacy.photoUrl);
      buffer = parsed.buffer;
      ext = parsed.ext;
    } catch {
      // Fallback to minimal valid JPEG if a legacy row had malformed base64
    }
    const { photoUrl } = await saveAttendancePhoto({
      projectCode: legacy.project.code,
      employeeNik: legacy.employee.nik,
      buffer,
      ext,
    });
    await prisma.attendanceLog.update({
      where: { id: legacy.id },
      data: { photoUrl },
    });
  }

  await prisma.leaveRequest.deleteMany({
    where: {
      reason: { contains: 'UAT' },
    },
  });

  const directorId = usersByEmail.get('director@ptssa.co.id')!;
  const presenterSimEmail = process.env.SMTP_OVERRIDE_TO?.trim() || 'adrianhalim05@gmail.com';

  const simulatedDocs: Array<{
    nik: string;
    projectId: string;
    leaveType: 'PERMIT_TO_WORK' | 'SITE_ASSIGNMENT' | 'HSE_CLEARANCE' | 'ANNUAL' | 'SICK';
    status: 'PENDING' | 'APPROVED';
    daysOffset: number;
    durationDays: number;
    reason: string;
    recipientEmail: string;
    documentNumber?: string;
    verificationCode?: string;
    reviewNotes?: string;
    targetRole?: UserRole;
  }> = [
    {
      nik: 'SSA-2023-028',
      projectId: batangProjectId,
      leaveType: 'SITE_ASSIGNMENT',
      status: 'APPROVED',
      daysOffset: 0,
      durationDays: 14,
      reason: 'Surat Tugas Lead Structural Engineer erection bay turbin PLTU Batang Unit 2',
      recipientEmail: presenterSimEmail,
      documentNumber: 'STG/SSA/2026/12/0001',
      verificationCode: 'SSA-VER-9F3C10A4B821',
      reviewNotes: 'Disetujui HRD. Surat tugas resmi siap digunakan di site Batang.',
      targetRole: 'ENG_CIVIL',
    },
    {
      nik: 'SSA-2023-055',
      projectId: morowaliProjectId,
      leaveType: 'HSE_CLEARANCE',
      status: 'APPROVED',
      daysOffset: 1,
      durationDays: 30,
      reason: 'HSE Clearance pekerjaan panel MCC & grounding substation smelter Morowali',
      recipientEmail: 'electrical@ptssa.co.id',
      documentNumber: 'HSE/SSA/2026/12/0002',
      verificationCode: 'SSA-VER-7D2E41C903AB',
      reviewNotes: 'Sertifikat AK3 Listrik valid. Diizinkan masuk area substation Morowali.',
      targetRole: 'ENG_ELECTRICAL',
    },
    {
      nik: 'SSA-2023-041',
      projectId: balikpapanProjectId,
      leaveType: 'PERMIT_TO_WORK',
      status: 'PENDING',
      daysOffset: 2,
      durationDays: 5,
      reason: 'Izin kerja pengelasan & tie-in pipe rack area Tank Farm Kilang Balikpapan',
      recipientEmail: 'mechanical@ptssa.co.id',
    },
  ];

  for (const docSpec of simulatedDocs) {
    const emp = await prisma.employee.findUnique({
      where: { nik: docSpec.nik },
      select: { id: true, userId: true, fullName: true, nik: true },
    });
    if (!emp) continue;

    const existing = await prisma.leaveRequest.findFirst({
      where: docSpec.documentNumber
        ? { documentNumber: docSpec.documentNumber }
        : { employeeId: emp.id, leaveType: docSpec.leaveType, reason: docSpec.reason },
    });

    if (!existing) {
      const startDate = new Date(todayStartUtc.getTime() + docSpec.daysOffset * 86400000);
      const endDate = new Date(startDate.getTime() + docSpec.durationDays * 86400000);
      const created = await prisma.leaveRequest.create({
        data: {
          employeeId: emp.id,
          projectId: docSpec.projectId,
          leaveType: docSpec.leaveType,
          startDate,
          endDate,
          reason: docSpec.reason,
          status: docSpec.status,
          recipientEmail: docSpec.recipientEmail,
          submittedById: hrAdminId,
          ...(docSpec.status === 'APPROVED'
            ? {
                documentNumber: docSpec.documentNumber,
                verificationCode: docSpec.verificationCode,
                reviewedById: directorId,
                reviewedAt: new Date(),
                reviewNotes: docSpec.reviewNotes ?? null,
                emailStatus: 'SIMULATED_LOCAL',
                emailSentAt: new Date(),
              }
            : {}),
        },
      });

      if (docSpec.status === 'APPROVED' && docSpec.documentNumber) {
        await prisma.emailDispatchLog.create({
          data: {
            projectId: docSpec.projectId,
            relatedType: 'HR_DOCUMENT',
            relatedId: created.id,
            toEmail: docSpec.recipientEmail,
            subject: `[PT SSA HRD] ${docSpec.documentNumber} - ${docSpec.leaveType} (APPROVED)`,
            htmlBody: `<p>Yth. <strong>${emp.fullName}</strong> (${emp.nik}), dokumen <strong>${docSpec.documentNumber}</strong> telah disetujui (${docSpec.verificationCode}).</p>`,
            attachmentName: `${docSpec.documentNumber.replace(/\//g, '-')}.pdf`,
            deliveryMode: 'SIMULATED_LOCAL',
            status: 'SENT',
            messageId: `sim-seed-${created.id.slice(0, 8)}`,
            sentById: directorId,
          },
        });

        if (emp.userId && docSpec.targetRole) {
          await prisma.notification.create({
            data: {
              projectId: docSpec.projectId,
              targetRole: docSpec.targetRole,
              targetUserId: emp.userId,
              senderId: directorId,
              type: 'HR_DOCUMENT_DECISION',
              title: `Dokumen ${docSpec.documentNumber} APPROVED`,
              message: `Dokumen ${docSpec.leaveType} Anda telah disetujui dan dikirim ke ${docSpec.recipientEmail}. Klik untuk melihat PDF resmi.`,
              actionUrl: `/dashboard/employees?tab=leaves&docId=${created.id}`,
            },
          });
        }
      }
    }
  }

  const fajarEmployee = await prisma.employee.findUnique({
    where: { nik: 'SSA-2024-093' },
    select: { id: true },
  });
  if (fajarEmployee) {
    const existingPtw = await prisma.leaveRequest.findFirst({
      where: {
        employeeId: fajarEmployee.id,
        projectId: balikpapanProjectId,
        leaveType: 'PERMIT_TO_WORK',
        status: 'PENDING',
      },
    });
    if (!existingPtw) {
      await prisma.leaveRequest.create({
        data: {
          employeeId: fajarEmployee.id,
          projectId: balikpapanProjectId,
          leaveType: 'PERMIT_TO_WORK',
          startDate: new Date(todayStartUtc.getTime() + 24 * 3600 * 1000),
          endDate: new Date(todayStartUtc.getTime() + 72 * 3600 * 1000),
          reason: 'Hot-work & confined space tie-in header pipa tank farm Balikpapan',
          status: 'PENDING',
        },
      });
    }
  }

  const hrReviewerId = usersByEmail.get('hr.admin@ptssa.co.id')!;
  await seedBulkSimulation({
    prisma,
    organizationId: org.id,
    passwordHash,
    projectIds: [cikandeProjectId, batangProjectId, balikpapanProjectId, morowaliProjectId],
    hrReviewerId,
  });

  console.log(
    'Seeded PT SSA 8 division portals, 52 users/employees, 4 regions, 4 projects (4-site GPS), 16 BoQ sections, 5 suppliers, 4 PRs, 6-month attendance, 5 historical payroll runs, and expense claims.'
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
