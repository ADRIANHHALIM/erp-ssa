import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { UserRole } from '@prisma/client';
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
    { email: 'estimator@ptssa.co.id', fullName: 'Budi Santoso', role: 'ESTIMATOR' },
    { email: 'procurement@ptssa.co.id', fullName: 'Dewi Lestari', role: 'PROCUREMENT' },
    { email: 'engineer@ptssa.co.id', fullName: 'Hendra Wijaya', role: 'ENGINEER' },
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
      baseNotes: 'Baseline Jabodetabek-Banten fabrication & local haulage',
    },
    {
      code: 'JATENG-BATANG',
      name: 'Jawa Tengah — Batang Power & Industrial',
      laborIndex: 0.92,
      materialIndex: 1.06,
      mobilizationCostPerTon: 1450000,
      baseNotes: 'Inter-province heavy trailer mobilization from Cikande workshop',
    },
    {
      code: 'KALTIM-BALIKPAPAN',
      name: 'Kalimantan Timur — Balikpapan / IKN Corridor',
      laborIndex: 1.28,
      materialIndex: 1.22,
      mobilizationCostPerTon: 3850000,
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
      siteLat: -6.2055,
      siteLng: 106.3512,
      geofenceRadiusM: 500,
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
      geofenceRadiusM: 800,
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

  const catalogSeeds = [
    {
      code: 'MAT-STR-WF300',
      name: 'Baja WF 300x150x6.5x9 (SS400)',
      category: 'Structural Steel',
      unit: 'kg',
      baseMaterialRate: 16500,
      baseLaborRate: 3200,
      baseEquipmentRate: 850,
      weightKgPerUnit: 1,
    },
    {
      code: 'MAT-STR-HTBA325',
      name: 'Plat Sambung & Baut HTB A325',
      category: 'Connection & Fastener',
      unit: 'kg',
      baseMaterialRate: 24500,
      baseLaborRate: 4100,
      baseEquipmentRate: 600,
      weightKgPerUnit: 1,
    },
    {
      code: 'MAT-COAT-SA25',
      name: 'Sandblasting SA 2.5 & Epoxy Coating',
      category: 'Surface Protection',
      unit: 'm2',
      baseMaterialRate: 95000,
      baseLaborRate: 45000,
      baseEquipmentRate: 22000,
      weightKgPerUnit: 0.8,
    },
    {
      code: 'EQP-EREC-CR50T',
      name: 'Erection & Crane 50T',
      category: 'Erection & Rigging',
      unit: 'ton',
      baseMaterialRate: 0,
      baseLaborRate: 1850000,
      baseEquipmentRate: 2400000,
      weightKgPerUnit: 1000,
    },
    {
      code: 'CIV-FND-K350',
      name: 'Pondasi Beton K-350',
      category: 'Civil Substructure',
      unit: 'm3',
      baseMaterialRate: 1350000,
      baseLaborRate: 380000,
      baseEquipmentRate: 190000,
      weightKgPerUnit: 2400,
    },
    {
      code: 'MAT-ANC-M24',
      name: 'Anchor Bolt M24 (Grade 8.8 + Nut/Washer)',
      category: 'Anchor & Embeds',
      unit: 'pcs',
      baseMaterialRate: 145000,
      baseLaborRate: 25000,
      baseEquipmentRate: 5000,
      weightKgPerUnit: 4.2,
    },
  ];

  const catalogByCode = new Map<string, typeof catalogSeeds[number] & { id: string }>();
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

  const existingBoq = await prisma.boqHeader.findFirst({
    where: { projectId: batangProjectId, version: 1 },
  });

  if (!existingBoq) {
    const boqItemsSpec = [
      { code: 'MAT-STR-WF300', qty: 42000 },
      { code: 'MAT-STR-HTBA325', qty: 3800 },
      { code: 'MAT-COAT-SA25', qty: 1150 },
      { code: 'EQP-EREC-CR50T', qty: 45.8 },
      { code: 'MAT-ANC-M24', qty: 240 },
    ];

    const laborIdx = 0.92;
    const matIdx = 1.06;
    const mobPerTon = 1450000;

    let subtotalDirect = 0;
    let totalWeightKg = 0;

    const computedItems = boqItemsSpec.map(({ code, qty }) => {
      const cat = catalogByCode.get(code)!;
      const unitRate =
        cat.baseMaterialRate * matIdx +
        cat.baseLaborRate * laborIdx +
        cat.baseEquipmentRate;
      const totalCost = Math.round(unitRate * qty);
      subtotalDirect += totalCost;
      totalWeightKg += cat.weightKgPerUnit * qty;

      return {
        catalogId: cat.id,
        itemName: cat.name,
        unit: cat.unit,
        quantity: qty,
        unitRateApplied: Math.round(unitRate),
        totalCost,
        notes: 'Initial structural estimate — PLTU Batang Unit 2',
      };
    });

    const mobilizationTotal = Math.round((totalWeightKg / 1000) * mobPerTon);
    const grandTotal = subtotalDirect + mobilizationTotal;

    await prisma.boqHeader.create({
      data: {
        projectId: batangProjectId,
        version: 1,
        title: 'BoQ Pekerjaan Struktur Baja — Conveyor & Turbine Bay Unit 2',
        status: 'DRAFT',
        regionId: batangId,
        subtotalDirect,
        mobilizationTotal,
        grandTotal,
        createdById: estimatorId,
        items: {
          create: computedItems,
        },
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

  const existingPrCount = await prisma.purchaseRequest.count();
  if (existingPrCount === 0) {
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

  const employeeSeeds = [
    {
      nik: 'SSA-2021-001',
      userId: usersByEmail.get('hr.admin@ptssa.co.id') ?? null,
      fullName: 'Rina Kusuma',
      division: 'Human Capital & GA',
      jobTitle: 'HR & Payroll Manager',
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
      division: 'Engineering & Estimation',
      jobTitle: 'Lead Structural Estimator',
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
      nik: 'SSA-2023-028',
      userId: usersByEmail.get('engineer@ptssa.co.id') ?? null,
      fullName: 'Hendra Wijaya',
      division: 'Site Construction',
      jobTitle: 'Site Structural Engineer',
      assignedProjectId: batangProjectId,
      baseSalary: 15500000,
      birthDate: new Date('1993-02-09'),
      hseCertName: 'Ahli K3 Konstruksi Muda',
      hseCertExpiry: new Date('2027-05-20'),
      email: 'engineer@ptssa.co.id',
      phone: '+62 815-7703-3303',
      bankAccount: 'BNI 0844129901',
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

  console.log('Seeded PT SSA organization, 5 users, 3 regions, 2 projects, 6 catalog items, 1 draft BoQ, 3 suppliers, and 4 employees.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
