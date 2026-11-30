import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { BoqDivision, DivisionSubmissionStatus, UserRole } from '@prisma/client';
import prisma from '../lib/prisma';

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
      mobilizationCostPerTon: 350000,
      priceSourceRef: 'HSPK Provinsi Banten 2026 + IKK BPS 100.0 + UMP Banten',
      bpsProvinceKeyword: 'banten',
      ikkValue: 100.0,
      syncSource: 'SEED_BASELINE',
      lastSyncedAt: null,
      baseNotes: 'Baseline Jabodetabek-Banten fabrication & local haulage',
    },
    {
      code: 'JATENG-BATANG',
      name: 'Jawa Tengah — Batang Power & Industrial',
      laborIndex: 0.92,
      materialIndex: 1.06,
      mobilizationCostPerTon: 1450000,
      priceSourceRef: 'HSPK Kab. Batang 2026 + IKK BPS 106.0 + UMK Kab. Batang',
      bpsProvinceKeyword: 'jawa tengah',
      ikkValue: 106.0,
      syncSource: 'SEED_BASELINE',
      lastSyncedAt: null,
      baseNotes: 'Inter-province heavy trailer mobilization from Cikande workshop',
    },
    {
      code: 'KALTIM-BALIKPAPAN',
      name: 'Kalimantan Timur — Balikpapan / IKN Corridor',
      laborIndex: 1.28,
      materialIndex: 1.22,
      mobilizationCostPerTon: 3850000,
      priceSourceRef: 'HSPK Kota Balikpapan / IKN 2026 + IKK BPS 122.0 + UMK Balikpapan',
      bpsProvinceKeyword: 'kalimantan timur',
      ikkValue: 122.0,
      syncSource: 'SEED_BASELINE',
      lastSyncedAt: null,
      baseNotes: 'Sea freight + LCT barge mobilization & remote site allowance',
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

  const projectSeeds = [
    {
      code: 'PRJ-SSA-2026-001',
      name: 'Workshop Fabrikasi Baja Cikande',
      clientName: 'PT Krakatau Industrial Estate',
      regionId: cikandeId,
      siteAddress: 'Kawasan Industri Modern Cikande Kav. 14, Serang, Banten',
      siteLat: -6.1789054,
      siteLng: 106.3284723,
      geofenceRadiusM: 100,
      status: 'ACTIVE',
    },
    {
      code: 'PRJ-SSA-2026-002',
      name: 'Erection Steel Structure PLTU Batang Unit 2',
      clientName: 'PT Bhimasena Power Indonesia',
      regionId: batangId,
      siteAddress: 'Jl. Raya Ujungnegoro KM 5, Kab. Batang, Jawa Tengah',
      siteLat: -6.9175,
      siteLng: 109.7305,
      geofenceRadiusM: 100,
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

  const batangProjectId = projectsByCode.get('PRJ-SSA-2026-002')!;
  const estimatorId = usersByEmail.get('estimator@ptssa.co.id')!;
  const hrAdminId = usersByEmail.get('hr.admin@ptssa.co.id')!;
  const civilId = usersByEmail.get('civil@ptssa.co.id')!;
  const mechId = usersByEmail.get('mechanical@ptssa.co.id')!;

  let boqHeader = await prisma.boqHeader.findFirst({
    where: { projectId: batangProjectId, version: 1 },
  });

  const existingSectionCount = boqHeader
    ? await prisma.boqDivisionSection.count({ where: { boqHeaderId: boqHeader.id } })
    : 0;

  if (!boqHeader || existingSectionCount === 0) {
    if (!boqHeader) {
      boqHeader = await prisma.boqHeader.create({
        data: {
          projectId: batangProjectId,
          version: 1,
          title: 'BoQ Pekerjaan Struktur Baja & MEP — Conveyor & Turbine Bay Unit 2',
          status: 'DRAFT',
          regionId: batangId,
          subtotalDirect: 0,
          mobilizationTotal: 0,
          grandTotal: 0,
          createdById: estimatorId,
        },
      });
    } else {
      await prisma.boqItem.deleteMany({ where: { boqHeaderId: boqHeader.id } });
    }

    const laborIdx = 0.92;
    const matIdx = 1.06;
    const mobPerTon = 1450000;

    const sectionSpecs: Array<{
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
    }> = [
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
          {
            code: 'MAT-STR-HTBA325',
            qty: 3800,
            notes: 'Gusset plate & end-plate splice',
          },
          {
            code: 'CIV-FND-K350',
            qty: 165,
            notes: 'Pedestal beton bay turbin & anchor grouting',
          },
        ],
      },
      {
        division: 'MECHANICAL_PIPING',
        assignedRole: 'ENG_MECHANICAL',
        status: 'SUBMITTED',
        submittedById: mechId,
        submittedAt: new Date(Date.now() - 8 * 3600 * 1000),
        items: [
          {
            code: 'EQP-EREC-CR50T',
            qty: 45.8,
            notes: 'Lifting truss bay & gantry girder',
          },
          {
            code: 'MEC-PIP-CS6',
            qty: 320,
            notes: 'Cooling water header & fire hydrant line',
          },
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
    ];

    let totalDirect = 0;
    let totalWeightKg = 0;

    for (const sec of sectionSpecs) {
      let secMat = 0;
      let secLab = 0;
      let secTotal = 0;

      const itemsToCreate = sec.items.map((spec, idx) => {
        const cat = catalogByCode.get(spec.code)!;
        const defaultMat = Math.round(cat.baseMaterialRate * matIdx);
        const defaultLab = Math.round(cat.baseLaborRate * laborIdx);
        const matRate = spec.overrideMatRate ?? defaultMat;
        const labRate = spec.overrideLabRate ?? defaultLab;
        const unitRate = matRate + labRate;
        const lineMat = Math.round(spec.qty * matRate);
        const lineTotal = Math.round(spec.qty * unitRate);
        const lineLab = lineTotal - lineMat;

        secMat += lineMat;
        secLab += lineLab;
        secTotal += lineTotal;
        totalDirect += lineTotal;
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
          defaultMaterialRate: defaultMat,
          defaultLaborRate: defaultLab,
          isManuallyEdited: spec.overrideMatRate !== undefined || spec.overrideLabRate !== undefined,
          overrideReason: spec.overrideReason ?? null,
          unitRateApplied: unitRate,
          totalCost: lineTotal,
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

    const mobilizationTotal = Math.round((totalWeightKg / 1000) * mobPerTon);
    const grandTotal = totalDirect + mobilizationTotal;

    await prisma.boqHeader.update({
      where: { id: boqHeader.id },
      data: {
        subtotalDirect: totalDirect,
        mobilizationTotal,
        grandTotal,
      },
    });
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

  const cikandeProjectId = projectsByCode.get('PRJ-SSA-2026-001')!;

  const existingPr100 = await prisma.purchaseRequest.findUnique({
    where: { prNumber: 'PR-SSA-2026-100' },
  });
  if (!existingPr100) {
    await prisma.purchaseRequest.create({
      data: {
        prNumber: 'PR-SSA-2026-100',
        projectId: cikandeProjectId,
        title: 'Pengadaan Baja Profil WF 300 & Baut HTB A325 — Fabrikasi Cikande',
        status: 'OPEN_BIDDING',
        totalEstimate: 540000000,
        vendorQuotes: {
          create: [
            {
              supplierId: suppliersByCode.get('SUP-SSA-001')!,
              quotedAmount: 518500000,
              leadTimeDays: 14,
              notes: 'FOB Cikande, mill certificate SNI/JIS included.',
              isSelected: false,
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
        projectId: cikandeProjectId,
        title: 'Pengadaan Panel Distribusi & Grounding Material — Workshop Cikande',
        status: 'OPEN_BIDDING',
        totalEstimate: 315000000,
        vendorQuotes: {
          create: [
            {
              supplierId: suppliersByCode.get('SUP-SSA-002')!,
              quotedAmount: 294000000,
              leadTimeDays: 12,
              notes: 'Under Rp 500M DOA threshold (Standard Tier test)',
              isSelected: false,
            },
            {
              supplierId: suppliersByCode.get('SUP-SSA-003')!,
              quotedAmount: 312000000,
              leadTimeDays: 7,
              notes: 'Ready stock workshop panel & earthing kit',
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
      division: 'Executive Management',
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
      division: 'Human Capital & GA',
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
      division: 'Supply Chain & Procurement',
      jobTitle: 'Procurement Specialist',
      assignedProjectId: cikandeProjectId,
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
      division: 'Civil & Structural Engineering',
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
      division: 'Mechanical & Piping Engineering',
      jobTitle: 'Mechanical & Piping Engineer',
      assignedProjectId: batangProjectId,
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
      assignedProjectId: batangProjectId,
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
      division: 'Fabrication & Erection',
      jobTitle: 'Senior Welder 6G',
      assignedProjectId: cikandeProjectId,
      baseSalary: 8200000,
      birthDate: new Date('1995-11-03'),
      hseCertName: 'Sertifikat Welder 6G Migas/BNSP',
      // Intentionally expired for Phase 4 HSE compliance warning demo
      hseCertExpiry: new Date('2025-11-15'),
      email: 'worker.welder@ptssa.co.id',
      phone: '+62 852-6604-4404',
      bankAccount: 'BRI 038801044920501',
    },
  ];

  for (const emp of employeeSeeds) {
    await prisma.employee.upsert({
      where: { nik: emp.nik },
      update: emp,
      create: emp,
    });
  }

  console.log(
    'Seeded PT SSA 8 division portals, 3 regions (with HSPK/IKK/UMP refs), 14 multi-division catalog items, 4-section Batang BoQ, 2 PRs, and 8 employees.'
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
