import type { PrismaClient, UserRole } from '@prisma/client';
import { saveAttendancePhoto } from '../lib/storage';
import {
  getPreviousClosedPeriods,
  getWibDayBoundsUtc,
  getWibParts,
  getWibPeriodBoundsUtc,
} from '../lib/worldTime';

const MINIMAL_SEED_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64'
);

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ExtraUserSpec {
  nik: string;
  fullName: string;
  email: string;
  role: UserRole;
  division: string;
  jobTitle: string;
  siteIdx: number; // 0=Cikande, 1=Batang, 2=Balikpapan, 3=Morowali
  baseSalary: number;
  hseStatus: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED';
}

// 44 additional users -> combined with 8 primary demo accounts = 52 total users
// Role totals: HR_ADMIN=4, DIRECTOR=2, ESTIMATOR=5, PROCUREMENT=5, ENG_CIVIL=8, ENG_MECHANICAL=8, ENG_ELECTRICAL=7, WORKER=13
const EXTRA_USER_SPECS: ExtraUserSpec[] = [
  // +3 HR_ADMIN (total 4)
  { nik: 'SSA-2025-101', fullName: 'Nadia Permatasari', email: 'nadia.permatasari@ptssa.co.id', role: 'HR_ADMIN', division: 'HR & GA', jobTitle: 'HR Payroll & Compliance Officer', siteIdx: 0, baseSalary: 12500000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-102', fullName: 'Rizaldy Hakim', email: 'rizaldy.hakim@ptssa.co.id', role: 'HR_ADMIN', division: 'HR & GA', jobTitle: 'Site HR & HSE Coordinator', siteIdx: 1, baseSalary: 11800000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-103', fullName: 'Lestari Handayani', email: 'lestari.handayani@ptssa.co.id', role: 'HR_ADMIN', division: 'HR & GA', jobTitle: 'Talent & Mobilization Specialist', siteIdx: 2, baseSalary: 11500000, hseStatus: 'EXPIRING_SOON' },

  // +1 DIRECTOR (total 2)
  { nik: 'SSA-2025-104', fullName: 'Ir. Gunawan Prasetyo', email: 'gunawan.prasetyo@ptssa.co.id', role: 'DIRECTOR', division: 'Management', jobTitle: 'Operations Director', siteIdx: 0, baseSalary: 30000000, hseStatus: 'VALID' },

  // +4 ESTIMATOR (total 5)
  { nik: 'SSA-2025-105', fullName: 'Andika Wijaksana', email: 'andika.wijaksana@ptssa.co.id', role: 'ESTIMATOR', division: 'Proposal & Cost Control', jobTitle: 'Senior Quantity Surveyor', siteIdx: 0, baseSalary: 15500000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-106', fullName: 'Ratna Puspitasari', email: 'ratna.puspitasari@ptssa.co.id', role: 'ESTIMATOR', division: 'Proposal & Cost Control', jobTitle: 'Cost Control Engineer', siteIdx: 1, baseSalary: 14200000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-107', fullName: 'Yoga Mahendra', email: 'yoga.mahendra@ptssa.co.id', role: 'ESTIMATOR', division: 'Proposal & Cost Control', jobTitle: 'MEP Cost Estimator', siteIdx: 2, baseSalary: 14800000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-108', fullName: 'Siti Rahmawati', email: 'siti.rahmawati@ptssa.co.id', role: 'ESTIMATOR', division: 'Proposal & Cost Control', jobTitle: 'Junior Estimator', siteIdx: 3, baseSalary: 10500000, hseStatus: 'VALID' },

  // +4 PROCUREMENT (total 5)
  { nik: 'SSA-2025-109', fullName: 'Bambang Sudjatmiko', email: 'bambang.sudjatmiko@ptssa.co.id', role: 'PROCUREMENT', division: 'Procurement', jobTitle: 'Senior Buyer Steel & Plate', siteIdx: 0, baseSalary: 14500000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-110', fullName: 'Maya Anggraini', email: 'maya.anggraini@ptssa.co.id', role: 'PROCUREMENT', division: 'Procurement', jobTitle: 'Logistics & Mobilization Lead', siteIdx: 2, baseSalary: 13800000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-111', fullName: 'Hafiz Ramadhan', email: 'hafiz.ramadhan@ptssa.co.id', role: 'PROCUREMENT', division: 'Procurement', jobTitle: 'Expediting Officer', siteIdx: 1, baseSalary: 11200000, hseStatus: 'EXPIRING_SOON' },
  { nik: 'SSA-2025-112', fullName: 'Vina Oktaviani', email: 'vina.oktaviani@ptssa.co.id', role: 'PROCUREMENT', division: 'Procurement', jobTitle: 'Vendor Compliance Analyst', siteIdx: 3, baseSalary: 11600000, hseStatus: 'VALID' },

  // +7 ENG_CIVIL (total 8)
  { nik: 'SSA-2025-113', fullName: 'Eko Purnomo', email: 'eko.purnomo@ptssa.co.id', role: 'ENG_CIVIL', division: 'Civil & Structural', jobTitle: 'Structural Steel Engineer', siteIdx: 0, baseSalary: 15200000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-114', fullName: 'Arif Budiman', email: 'arif.budiman@ptssa.co.id', role: 'ENG_CIVIL', division: 'Civil & Structural', jobTitle: 'Foundation & Piling Engineer', siteIdx: 1, baseSalary: 14600000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-115', fullName: 'Dian Pertiwi', email: 'dian.pertiwi@ptssa.co.id', role: 'ENG_CIVIL', division: 'Civil & Structural', jobTitle: 'QA/QC Civil Inspector', siteIdx: 2, baseSalary: 13200000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-116', fullName: 'Reza Pahlevi', email: 'reza.pahlevi@ptssa.co.id', role: 'ENG_CIVIL', division: 'Civil & Structural', jobTitle: 'Site Civil Supervisor', siteIdx: 3, baseSalary: 13900000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-117', fullName: 'Taufik Hidayat', email: 'taufik.hidayat@ptssa.co.id', role: 'ENG_CIVIL', division: 'Civil & Structural', jobTitle: 'Tekla Steel Detailer', siteIdx: 0, baseSalary: 12400000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-118', fullName: 'Indah Kusumawati', email: 'indah.kusumawati@ptssa.co.id', role: 'ENG_CIVIL', division: 'Civil & Structural', jobTitle: 'Geotechnical Engineer', siteIdx: 1, baseSalary: 14100000, hseStatus: 'EXPIRING_SOON' },
  { nik: 'SSA-2025-119', fullName: 'Galih Saputra', email: 'galih.saputra@ptssa.co.id', role: 'ENG_CIVIL', division: 'Civil & Structural', jobTitle: 'Junior Structural Engineer', siteIdx: 3, baseSalary: 10800000, hseStatus: 'VALID' },

  // +7 ENG_MECHANICAL (total 8, incl. existing Fajar Nugroho)
  { nik: 'SSA-2024-093', fullName: 'Fajar Nugroho', email: 'fajar.nugroho@ptssa.co.id', role: 'ENG_MECHANICAL', division: 'Mechanical & Piping', jobTitle: 'Piping Supervisor', siteIdx: 2, baseSalary: 12800000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-120', fullName: 'Bagus Setiawan', email: 'bagus.setiawan@ptssa.co.id', role: 'ENG_MECHANICAL', division: 'Mechanical & Piping', jobTitle: 'Rotating Equipment Engineer', siteIdx: 2, baseSalary: 15800000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-121', fullName: 'Kurnia Sandi', email: 'kurnia.sandi@ptssa.co.id', role: 'ENG_MECHANICAL', division: 'Mechanical & Piping', jobTitle: 'Piping Stress Engineer', siteIdx: 3, baseSalary: 15400000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-122', fullName: 'Hendra Gunawan', email: 'hendra.gunawan@ptssa.co.id', role: 'ENG_MECHANICAL', division: 'Mechanical & Piping', jobTitle: 'Heavy Lift & Rigging Engineer', siteIdx: 1, baseSalary: 14700000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-123', fullName: 'Nugraha Putra', email: 'nugraha.putra@ptssa.co.id', role: 'ENG_MECHANICAL', division: 'Mechanical & Piping', jobTitle: 'NDT & Welding Coordinator', siteIdx: 0, baseSalary: 13600000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-124', fullName: 'Aditya Permana', email: 'aditya.permana@ptssa.co.id', role: 'ENG_MECHANICAL', division: 'Mechanical & Piping', jobTitle: 'HVAC & Fire Protection Engineer', siteIdx: 2, baseSalary: 13900000, hseStatus: 'EXPIRING_SOON' },
  { nik: 'SSA-2025-125', fullName: 'Ilham Akbar', email: 'ilham.akbar@ptssa.co.id', role: 'ENG_MECHANICAL', division: 'Mechanical & Piping', jobTitle: 'Junior Piping Engineer', siteIdx: 3, baseSalary: 10900000, hseStatus: 'VALID' },

  // +6 ENG_ELECTRICAL (total 7, incl. existing Bayu Kurniawan)
  { nik: 'SSA-2024-094', fullName: 'Bayu Kurniawan', email: 'bayu.kurniawan@ptssa.co.id', role: 'ENG_ELECTRICAL', division: 'Electrical & Instrumentation', jobTitle: 'High Voltage Technician', siteIdx: 3, baseSalary: 11200000, hseStatus: 'EXPIRING_SOON' },
  { nik: 'SSA-2025-126', fullName: 'Rizky Maulana', email: 'rizky.maulana@ptssa.co.id', role: 'ENG_ELECTRICAL', division: 'Electrical & Instrumentation', jobTitle: 'PLC & SCADA Specialist', siteIdx: 3, baseSalary: 16200000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-127', fullName: 'Mega Silvia', email: 'mega.silvia@ptssa.co.id', role: 'ENG_ELECTRICAL', division: 'Electrical & Instrumentation', jobTitle: 'Instrumentation Engineer', siteIdx: 2, baseSalary: 14900000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-128', fullName: 'Danang Prabowo', email: 'danang.prabowo@ptssa.co.id', role: 'ENG_ELECTRICAL', division: 'Electrical & Instrumentation', jobTitle: 'Substation & Transformer Lead', siteIdx: 1, baseSalary: 15100000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-129', fullName: 'Fitria Ningsih', email: 'fitria.ningsih@ptssa.co.id', role: 'ENG_ELECTRICAL', division: 'Electrical & Instrumentation', jobTitle: 'E&I QA/QC Engineer', siteIdx: 0, baseSalary: 13400000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-130', fullName: 'Feri Irawan', email: 'feri.irawan@ptssa.co.id', role: 'ENG_ELECTRICAL', division: 'Electrical & Instrumentation', jobTitle: 'Panel Commissioning Tech', siteIdx: 1, baseSalary: 11800000, hseStatus: 'VALID' },

  // +12 WORKER (total 13, incl. existing Rudi Hartono & Teguh Santoso)
  { nik: 'SSA-2024-091', fullName: 'Rudi Hartono', email: 'rudi.hartono@ptssa.co.id', role: 'WORKER', division: 'Field Operations', jobTitle: 'Steel Fitter Lead', siteIdx: 0, baseSalary: 9400000, hseStatus: 'VALID' },
  { nik: 'SSA-2024-092', fullName: 'Teguh Santoso', email: 'teguh.santoso@ptssa.co.id', role: 'WORKER', division: 'Mechanical & Piping', jobTitle: 'Rigger & Crane Signalman', siteIdx: 1, baseSalary: 9100000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-131', fullName: 'Slamet Riyadi', email: 'slamet.riyadi@ptssa.co.id', role: 'WORKER', division: 'Field Operations', jobTitle: 'Pipe Fitter Senior', siteIdx: 2, baseSalary: 8800000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-132', fullName: 'Joko Susilo', email: 'joko.susilo@ptssa.co.id', role: 'WORKER', division: 'Field Operations', jobTitle: 'Certified Scaffolder', siteIdx: 3, baseSalary: 8400000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-133', fullName: 'Wawan Setiawan', email: 'wawan.setiawan@ptssa.co.id', role: 'WORKER', division: 'Field Operations', jobTitle: 'Sandblaster & Coater', siteIdx: 0, baseSalary: 7600000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-134', fullName: 'Dedi Supriyadi', email: 'dedi.supriyadi@ptssa.co.id', role: 'WORKER', division: 'Field Operations', jobTitle: 'Mobile Crane Operator 50T', siteIdx: 1, baseSalary: 10200000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-135', fullName: 'Ahmad Fauzi', email: 'ahmad.fauzi@ptssa.co.id', role: 'WORKER', division: 'Field Operations', jobTitle: 'Welder SMAW/GTAW', siteIdx: 2, baseSalary: 8600000, hseStatus: 'EXPIRED' },
  { nik: 'SSA-2025-136', fullName: 'Yanto Basuki', email: 'yanto.basuki@ptssa.co.id', role: 'WORKER', division: 'Field Operations', jobTitle: 'Electrical Cable Puller', siteIdx: 3, baseSalary: 7400000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-137', fullName: 'Suyanto', email: 'suyanto@ptssa.co.id', role: 'WORKER', division: 'Field Operations', jobTitle: 'Steel Erection Helper', siteIdx: 0, baseSalary: 6400000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-138', fullName: 'Mulyono', email: 'mulyono@ptssa.co.id', role: 'WORKER', division: 'Field Operations', jobTitle: 'Civil Concrete Finisher', siteIdx: 1, baseSalary: 6800000, hseStatus: 'VALID' },
  { nik: 'SSA-2025-139', fullName: 'Herman Saputra', email: 'herman.saputra@ptssa.co.id', role: 'WORKER', division: 'Field Operations', jobTitle: 'Safety Fire Watcher', siteIdx: 2, baseSalary: 7200000, hseStatus: 'EXPIRING_SOON' },
  { nik: 'SSA-2025-140', fullName: 'Roni Hidayat', email: 'roni.hidayat@ptssa.co.id', role: 'WORKER', division: 'Field Operations', jobTitle: 'Site Material Helper', siteIdx: 3, baseSalary: 6200000, hseStatus: 'VALID' },
];

const EXPENSE_CATEGORIES = [
  'SITE_TRANSPORT',
  'PER_DIEM',
  'OVERTIME_MEAL',
  'SAFETY_GEAR',
  'VENDOR_TRAVEL',
  'MEDICAL_REIMBURSE',
] as const;

export async function seedBulkSimulation(params: {
  prisma: PrismaClient;
  organizationId: string;
  passwordHash: string;
  projectIds: [string, string, string, string];
  hrReviewerId: string;
}) {
  const { prisma, organizationId, passwordHash, projectIds, hrReviewerId } = params;

  for (let i = 0; i < EXTRA_USER_SPECS.length; i++) {
    const spec = EXTRA_USER_SPECS[i];
    const user = await prisma.user.upsert({
      where: { email: spec.email },
      update: {
        fullName: spec.fullName,
        role: spec.role,
        passwordHash,
        isActive: true,
      },
      create: {
        organizationId,
        email: spec.email,
        passwordHash,
        fullName: spec.fullName,
        role: spec.role,
        isActive: true,
      },
    });

    const hseExpiry =
      spec.hseStatus === 'EXPIRED'
        ? new Date('2025-10-15')
        : spec.hseStatus === 'EXPIRING_SOON'
        ? new Date(Date.now() + 12 * 24 * 60 * 60 * 1000)
        : new Date('2027-09-30');

    const birthYear = 1986 + (i % 12);
    const birthMonth = String((i % 12) + 1).padStart(2, '0');
    const birthDay = String(((i * 3) % 27) + 1).padStart(2, '0');

    await prisma.employee.upsert({
      where: { nik: spec.nik },
      update: {
        userId: user.id,
        fullName: spec.fullName,
        division: spec.division,
        jobTitle: spec.jobTitle,
        assignedProjectId: projectIds[spec.siteIdx],
        baseSalary: spec.baseSalary,
        email: spec.email,
      },
      create: {
        nik: spec.nik,
        userId: user.id,
        fullName: spec.fullName,
        division: spec.division,
        jobTitle: spec.jobTitle,
        assignedProjectId: projectIds[spec.siteIdx],
        baseSalary: spec.baseSalary,
        birthDate: new Date(`${birthYear}-${birthMonth}-${birthDay}`),
        hseCertName: `${spec.division} Competency Cert`,
        hseCertExpiry: hseExpiry,
        email: spec.email,
        phone: `+62 812-7700-${String(1000 + i)}`,
        bankAccount: `Mandiri 13300${String(9100000 + i * 137)}`,
      },
    });
  }

  // Skip heavy 12-month historical generation if 12 closed runs already exist
  const now = new Date();
  const todayParts = getWibParts(now);
  const closedPeriods = getPreviousClosedPeriods(12, now);
  const existingClosedCount = await prisma.payrollRun.count({
    where: { period: { in: closedPeriods } },
  });
  const existingExpenseCount = await prisma.expenseClaim.count();

  if (existingClosedCount >= 12 && existingExpenseCount >= 200) {
    return;
  }

  const allEmployees = await prisma.employee.findMany({
    orderBy: { nik: 'asc' },
    select: {
      id: true,
      nik: true,
      baseSalary: true,
      assignedProjectId: true,
    },
  });

  const locations = await prisma.attendanceLocation.findMany({
    where: { isActive: true },
    select: { id: true, code: true, name: true, projectId: true, latitude: true, longitude: true },
  });
  const locByProject = new Map(
    locations.filter((l) => l.projectId).map((l) => [l.projectId!, l])
  );
  const hqLocation = locations.find((l) => l.code === 'LOC-HQ-JKT') ?? locations[0];

  // Create 1 sample JPEG per location (5 files total) and reuse their URLs
  const photoUrlByLocId = new Map<string, string>();
  for (const loc of locations) {
    const { photoUrl } = await saveAttendancePhoto({
      projectCode: loc.code,
      employeeNik: 'SITE-HIST',
      buffer: MINIMAL_SEED_JPEG,
      ext: 'jpg',
    });
    photoUrlByLocId.set(loc.id, photoUrl);
  }

  const defaultLiveness = {
    up: { passed: true, angle: -0.21, at: 750 },
    down: { passed: true, angle: 0.2, at: 1550 },
    left: { passed: true, angle: -0.23, at: 2300 },
    right: { passed: true, angle: 0.24, at: 3100 },
    completedMs: 3100,
  };

  // Generate rolling 6-month weekdays up to yesterday (WIB), strictly <= now
  const todayWibStr = todayParts.isoDate;
  const histStartUtc = getWibPeriodBoundsUtc(closedPeriods[0]).startUtc;
  const todayStartUtc = getWibDayBoundsUtc(todayWibStr).startUtc;

  // Clean prior historical attendance logs before today so re-seed stays clean
  await prisma.attendanceLog.deleteMany({
    where: {
      serverTimestamp: { gte: histStartUtc, lt: todayStartUtc },
    },
  });

  const holidayRows = await prisma.publicHoliday.findMany({
    select: { holidayDate: true },
  });
  const holidaySet = new Set(holidayRows.map((h) => h.holidayDate));

  const weekdaysByMonth = new Map<string, string[]>();
  const histStartWibStr = getWibParts(histStartUtc).isoDate;
  const cursor = new Date(`${histStartWibStr}T12:00:00Z`);
  const endCursor = new Date(`${todayWibStr}T12:00:00Z`);
  while (cursor < endCursor) {
    const dateStr = cursor.toISOString().slice(0, 10);
    const dow = cursor.getUTCDay();
    if (dow >= 1 && dow <= 5 && !holidaySet.has(dateStr)) {
      const m = dateStr.slice(0, 7);
      const arr = weekdaysByMonth.get(m) ?? [];
      arr.push(dateStr);
      weekdaysByMonth.set(m, arr);
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  const rng = mulberry32(20261203);
  const logBatch: Array<{
    employeeId: string;
    projectId: string;
    locationId: string | null;
    locationName: string;
    type: 'CLOCK_IN' | 'CLOCK_OUT';
    lat: number;
    lng: number;
    distanceM: number;
    gpsAccuracyM: number;
    withinGeofence: boolean;
    livenessScore: number;
    livenessDirections: typeof defaultLiveness;
    shiftStatus: string;
    lateMinutes: number;
    overtimeMinutes: number;
    anomalyFlags: string[];
    hseWarning: boolean;
    photoUrl: string;
    serverTimestamp: Date;
  }> = [];

  type MonthStats = {
    presentDays: number;
    lateDays: number;
    absentDays: number;
    approvedLeaveDays: number;
    overtimeMinutes: number;
  };
  const statsByEmpMonth = new Map<string, MonthStats>();
  const leaveBatch: Array<{
    employeeId: string;
    projectId: string;
    leaveType: 'ANNUAL' | 'SICK' | 'PERMIT_TO_WORK' | 'SITE_ASSIGNMENT';
    startDate: Date;
    endDate: Date;
    reason: string;
    status: 'APPROVED';
    reviewedById: string;
    reviewedAt: Date;
    reviewNotes: string;
    documentNumber: string;
    emailStatus: string;
  }> = [];
  const correctionBatch: Array<{
    employeeId: string;
    projectId: string;
    locationId: string | null;
    workDate: Date;
    correctionType: string;
    requestedClockOut: Date;
    requestedOvertimeMinutes: number;
    reason: string;
    status: string;
    reviewedById: string;
    reviewedAt: Date;
    reviewNotes: string;
  }> = [];

  const LEAVE_TYPES: Array<'ANNUAL' | 'SICK' | 'PERMIT_TO_WORK' | 'SITE_ASSIGNMENT'> = [
    'ANNUAL',
    'SICK',
    'PERMIT_TO_WORK',
    'SITE_ASSIGNMENT',
  ];
  let leaveSeq = 1;

  for (let empIdx = 0; empIdx < allEmployees.length; empIdx++) {
    const emp = allEmployees[empIdx];
    const targetProjectId = emp.assignedProjectId ?? projectIds[0];
    const loc = locByProject.get(targetProjectId) ?? hqLocation;
    const photoUrl = (loc && photoUrlByLocId.get(loc.id)) || '/api/attendance/photos/seed.jpg';
    const isHighOtSite =
      targetProjectId === projectIds[2] || targetProjectId === projectIds[3];

    let empLateTotal = 0;
    let empOtTotal = 0;
    let empLeavesTotal = 0;
    let empCorrectionTotal = 0;

    for (const [monthKey, days] of weekdaysByMonth.entries()) {
      const st: MonthStats = {
        presentDays: 0,
        lateDays: 0,
        absentDays: 0,
        approvedLeaveDays: 0,
        overtimeMinutes: 0,
      };

      for (let dIdx = 0; dIdx < days.length; dIdx++) {
        const dayStr = days[dIdx];
        const roll = rng();

        // Occasional Alpha (0-2 days/month)
        if (roll < 0.03 && st.absentDays < 2) {
          st.absentDays++;
          continue;
        }

        // Approved Leave / PTW (2-5 days across the year)
        if (roll < 0.075 && empLeavesTotal < 5 && monthKey !== todayParts.period) {
          st.approvedLeaveDays++;
          empLeavesTotal++;
          const lType = LEAVE_TYPES[(empIdx + leaveSeq) % LEAVE_TYPES.length];
          const startDt = new Date(`${dayStr}T08:00:00+07:00`);
          const endDt = new Date(`${dayStr}T17:00:00+07:00`);
          leaveBatch.push({
            employeeId: emp.id,
            projectId: targetProjectId,
            leaveType: lType,
            startDate: startDt,
            endDate: endDt,
            reason: `${lType.replace(/_/g, ' ')} terjadwal (${emp.nik})`,
            status: 'APPROVED',
            reviewedById: hrReviewerId,
            reviewedAt: new Date(startDt.getTime() - 12 * 3600 * 1000),
            reviewNotes: 'Disetujui sesuai jadwal operasional EPC.',
            documentNumber: `HRD/SSA/${monthKey.replace('-', '/')}/${String(leaveSeq).padStart(4, '0')}`,
            emailStatus: 'SIMULATED_LOCAL',
          });
          leaveSeq++;
          continue;
        }

        st.presentDays++;
        const forceLate = empLateTotal === 0 && dIdx === days.length - 2 && monthKey === closedPeriods[closedPeriods.length - 1];
        const isLate = forceLate || rng() < 0.13;
        const lateMinutes = isLate ? Math.floor(16 + rng() * 58) : 0;
        if (isLate) {
          st.lateDays++;
          empLateTotal++;
        }

        const inMin = isLate ? 8 * 60 + lateMinutes : 7 * 60 + Math.floor(35 + rng() * 25);
        const dayStart = new Date(`${dayStr}T00:00:00+07:00`);
        const clockInTs = new Date(dayStart.getTime() + inMin * 60_000);
        if (clockInTs > now) continue;

        logBatch.push({
          employeeId: emp.id,
          projectId: targetProjectId,
          locationId: loc?.id ?? null,
          locationName: loc?.name ?? 'EPC Site',
          type: 'CLOCK_IN',
          lat: loc?.latitude ?? -6.2146,
          lng: loc?.longitude ?? 106.3827,
          distanceM: Number((12 + rng() * 65).toFixed(1)),
          gpsAccuracyM: Number((6 + rng() * 14).toFixed(1)),
          withinGeofence: true,
          livenessScore: Number((0.91 + rng() * 0.08).toFixed(2)),
          livenessDirections: defaultLiveness,
          shiftStatus: isLate ? 'LATE' : 'ON_TIME',
          lateMinutes,
          overtimeMinutes: 0,
          anomalyFlags: [],
          hseWarning: false,
          photoUrl,
          serverTimestamp: clockInTs,
        });

        // 97% have paired CLOCK_OUT
        if (rng() < 0.97) {
          const forceOt = empOtTotal === 0 && dIdx === days.length - 1 && monthKey === closedPeriods[closedPeriods.length - 1];
          const hasOt = forceOt || rng() < (isHighOtSite ? 0.34 : 0.18);
          const otMin = hasOt ? Math.floor(60 + rng() * 150) : 0;
          const isEarlyOut = !hasOt && rng() < 0.03;
          st.overtimeMinutes += otMin;
          if (otMin > 0) empOtTotal++;

          const outMin = isEarlyOut
            ? 16 * 60 + Math.floor(10 + rng() * 25)
            : 17 * 60 + otMin + Math.floor(rng() * 12);
          const clockOutTs = new Date(dayStart.getTime() + outMin * 60_000);
          if (clockOutTs <= now) {
            logBatch.push({
              employeeId: emp.id,
              projectId: targetProjectId,
              locationId: loc?.id ?? null,
              locationName: loc?.name ?? 'EPC Site',
              type: 'CLOCK_OUT',
              lat: loc?.latitude ?? -6.2146,
              lng: loc?.longitude ?? 106.3827,
              distanceM: Number((12 + rng() * 65).toFixed(1)),
              gpsAccuracyM: Number((6 + rng() * 14).toFixed(1)),
              withinGeofence: true,
              livenessScore: Number((0.91 + rng() * 0.08).toFixed(2)),
              livenessDirections: defaultLiveness,
              shiftStatus: otMin >= 30 ? 'OVERTIME' : isEarlyOut ? 'EARLY_OUT' : 'ON_TIME',
              lateMinutes: 0,
              overtimeMinutes: otMin,
              anomalyFlags: [],
              hseWarning: false,
              photoUrl,
              serverTimestamp: clockOutTs,
            });
          }
        } else if (empCorrectionTotal < 2 && monthKey !== todayParts.period) {
          empCorrectionTotal++;
          const corrOut = new Date(dayStart.getTime() + 17 * 60 * 60_000);
          if (corrOut <= now) {
            correctionBatch.push({
              employeeId: emp.id,
              projectId: targetProjectId,
              locationId: loc?.id ?? null,
              workDate: dayStart,
              correctionType: 'MISSED_CLOCK_OUT',
              requestedClockOut: corrOut,
              requestedOvertimeMinutes: 0,
              reason: `Lupa clock-out setelah briefing sore (${dayStr})`,
              status: 'APPROVED',
              reviewedById: hrReviewerId,
              reviewedAt: new Date(Math.min(now.getTime(), dayStart.getTime() + 20 * 3600 * 1000)),
              reviewNotes: 'Diverifikasi supervisor site.',
            });
          }
        }
      }

      statsByEmpMonth.set(`${emp.id}:${monthKey}`, st);
    }
  }

  async function createManyChunked<T>(rows: T[], insertFn: (chunk: T[]) => Promise<unknown>) {
    for (let i = 0; i < rows.length; i += 1000) {
      await insertFn(rows.slice(i, i + 1000));
    }
  }

  await createManyChunked(logBatch, (chunk) =>
    prisma.attendanceLog.createMany({ data: chunk, skipDuplicates: true })
  );
  await createManyChunked(leaveBatch, (chunk) =>
    prisma.leaveRequest.createMany({ data: chunk, skipDuplicates: true })
  );
  await createManyChunked(correctionBatch, (chunk) =>
    prisma.attendanceCorrection.createMany({ data: chunk, skipDuplicates: true })
  );

  // Seed 12 closed PayrollRuns for all 52 users (= 624 payslips)
  if (existingClosedCount < 12) {
    await prisma.payrollRun.deleteMany({
      where: { period: { in: closedPeriods } },
    });

    for (const period of closedPeriods) {
      const payslipRows = allEmployees.map((emp) => {
        const st = statsByEmpMonth.get(`${emp.id}:${period}`) ?? {
          presentDays: 20,
          lateDays: 1,
          absentDays: 0,
          approvedLeaveDays: 1,
          overtimeMinutes: 240,
        };
        const baseSalary = Math.round(Number(emp.baseSalary));
        const overtimeHours = Number((st.overtimeMinutes / 60).toFixed(2));
        const attendanceAllowance = st.presentDays * 75_000;
        const overtimePay = Math.round((baseSalary / 173) * overtimeHours * 1.5);
        const attendanceDeduction = Math.round((baseSalary / 22) * st.absentDays);

        const grossSalary = baseSalary + attendanceAllowance + overtimePay;
        const bpjsKesehatan = Math.round(baseSalary * 0.01);
        const bpjsTk = Math.round(baseSalary * 0.03);
        const pph21Est = Math.round(Math.max(0, grossSalary - 4_500_000) * 0.05);
        const deductions = bpjsKesehatan + bpjsTk + pph21Est + attendanceDeduction;
        const netSalary = Math.max(0, grossSalary - deductions);

        return {
          employeeId: emp.id,
          grossSalary,
          deductions,
          netSalary,
          presentDays: st.presentDays,
          lateDays: st.lateDays,
          absentDays: st.absentDays,
          approvedLeaveDays: st.approvedLeaveDays,
          overtimeHours,
          attendanceAllowance,
          overtimePay,
          attendanceDeduction,
          dispatchStatus: 'SENT' as const,
          dispatchedAt: new Date(`${period}-28T10:00:00+07:00`),
        };
      });

      const totalNet = payslipRows.reduce((s, r) => s + r.netSalary, 0);
      const run = await prisma.payrollRun.create({
        data: {
          period,
          status: 'DISPATCHED',
          totalNet,
          createdById: hrReviewerId,
          createdAt: new Date(`${period}-28T09:00:00+07:00`),
        },
      });
      await createManyChunked(
        payslipRows.map((p) => ({ ...p, payrollRunId: run.id })),
        (chunk) => prisma.payslip.createMany({ data: chunk })
      );
    }
  }

  // Seed 5 historical ExpenseClaims per user across the 12-month window
  if (existingExpenseCount < 200) {
    const expenseBatch: Array<{
      claimNumber: string;
      employeeId: string;
      projectId: string | null;
      category: string;
      period: string;
      expenseDate: Date;
      amount: number;
      description: string;
      receiptRef: string;
      status: string;
      reviewedById: string | null;
      reviewedAt: Date | null;
      reviewNotes: string | null;
      paidAt: Date | null;
    }> = [];

    let claimSeq = 1;
    const claimPeriods = [
      closedPeriods[1],
      closedPeriods[4],
      closedPeriods[7],
      closedPeriods[10],
      todayParts.period,
    ];
    for (const emp of allEmployees) {
      for (let k = 0; k < claimPeriods.length; k++) {
        const p = claimPeriods[k];
        const cat = EXPENSE_CATEGORIES[(claimSeq + k) % EXPENSE_CATEGORIES.length];
        const amount = 150_000 + ((claimSeq * 75_000) % 950_000);
        const isCurrentMonth = p === todayParts.period;
        const status = isCurrentMonth
          ? claimSeq % 2 === 0
            ? 'PENDING'
            : 'APPROVED'
          : claimSeq % 9 === 0
          ? 'REJECTED'
          : 'PAID';

        const clampToNow = (target: Date) =>
          target.getTime() > now.getTime() ? new Date(now.getTime() - 60_000) : target;

        const expDate = clampToNow(new Date(`${p}-15T12:00:00+07:00`));
        const revDate = clampToNow(new Date(`${p}-20T14:00:00+07:00`));
        const paidDate = clampToNow(new Date(`${p}-28T16:00:00+07:00`));

        expenseBatch.push({
          claimNumber: `CLM/SSA/${p.replace('-', '/')}/${String(claimSeq).padStart(4, '0')}`,
          employeeId: emp.id,
          projectId: emp.assignedProjectId ?? projectIds[0],
          category: cat,
          period: p,
          expenseDate: expDate,
          amount,
          description: `${cat.replace('_', ' ')} operasional lapangan ${emp.nik}`,
          receiptRef: `INV-GA-${p.replace('-', '')}-${String(claimSeq).padStart(4, '0')}`,
          status,
          reviewedById: status === 'PENDING' ? null : hrReviewerId,
          reviewedAt: status === 'PENDING' ? null : revDate,
          reviewNotes:
            status === 'REJECTED'
              ? 'Struk tidak terbaca, mohon ajukan ulang.'
              : status === 'PENDING'
              ? null
              : 'Terverifikasi oleh HR & Finance.',
          paidAt: status === 'PAID' ? paidDate : null,
        });
        claimSeq++;
      }
    }

    await createManyChunked(expenseBatch, (chunk) =>
      prisma.expenseClaim.createMany({ data: chunk, skipDuplicates: true })
    );
  }
}
