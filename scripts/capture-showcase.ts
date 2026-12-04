import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type BrowserContext, type Page } from 'playwright';

const BASE_URL = (process.env.SHOWCASE_BASE_URL || 'http://127.0.0.1:3109').replace(/\/+$/, '');
const DEMO_PASSWORD = process.env.UAT_PASSWORD || 'SsaDemo2026!';
const OUT_DIR = path.join(process.cwd(), '.showcase-tmp');

export interface ShowcaseShot {
  filename: string;
  title: string;
  module: string;
  role: string;
  route: string;
  caption: string;
}

export const SHOWCASE_MANIFEST: ShowcaseShot[] = [
  {
    filename: '01-hr-command-overview.png',
    title: 'HR Central Command & Project Budget Absorption',
    module: 'M1 · Overview & Analytics',
    role: 'HR_ADMIN',
    route: '/dashboard',
    caption:
      'Command overview untuk HR & Central Admin menampilkan KPI manpower, status K3/HSE, Live WIB World Clock, dan grafik dual-axis Ringkasan Anggaran Proyek & Serapan PO lintas 4 site EPC.',
  },
  {
    filename: '02-director-doa-overview.png',
    title: 'Project Director DOA & Executive Governance',
    module: 'M1 · Executive Portal',
    role: 'DIRECTOR',
    route: '/dashboard',
    caption:
      'Portal Project Director menampilkan antrean persetujuan DOA (>= Rp 500 Juta), status Master BoQ 4 divisi, serta grafik serapan anggaran proyek dengan klik-untuk-berpindah proyek.',
  },
  {
    filename: '03-projects-4site-registry.png',
    title: '4-Site EPC Project & Geofence Registry',
    module: 'M2 · Projects',
    role: 'HR_ADMIN',
    route: '/dashboard/projects',
    caption:
      'Registri 4 site EPC PT SSA (Workshop Cikande, PLTU Batang Unit 2, Kilang Balikpapan RDMP, Smelter Morowali) dengan koordinat GPS, radius geofence, dan indeks kemahalan regional.',
  },
  {
    filename: '04-boq-rab-recap.png',
    title: 'Multi-Division BoQ & EPC RAB Recapitulation',
    module: 'M3 · Multi-Division BoQ',
    role: 'ESTIMATOR',
    route: '/dashboard/boq',
    caption:
      'Rekapitulasi RAB EPC Grade 7 memisahkan Direct Cost (Div I–III), Indirect/HSE & Mobilisasi (Div IV), komponen sewa alat, OHP %, Contingency %, DPP, PPN 11%, serta grafik proporsi biaya per divisi.',
  },
  {
    filename: '05-boq-worksheet-items.png',
    title: 'BoQ Worksheet (Material, Upah, Equipment & MTO)',
    module: 'M3 · Multi-Division BoQ',
    role: 'ESTIMATOR',
    route: '/dashboard/boq',
    caption:
      'Worksheet detail BoQ per divisi dengan harga satuan Material, Upah, dan Equipment, pencarian/filter item, badge Procured MTO, serta aksi Import/Export Excel (.xlsx) dan Revision Diff.',
  },
  {
    filename: '06-procurement-vendor-matrix.png',
    title: 'Procurement RFQ Vendor Matrix & BoQ Ceiling',
    module: 'M4 · Procurement & DOA',
    role: 'PROCUREMENT',
    route: '/dashboard/procurement',
    caption:
      'Matriks perbandingan penawaran vendor EPC dengan indikator penawaran terendah, selisih terhadap pagu BoQ, dan alur persetujuan DOA bertingkat.',
  },
  {
    filename: '07-suppliers-master.png',
    title: 'EPC Suppliers Master Registry',
    module: 'M5 · Suppliers',
    role: 'PROCUREMENT',
    route: '/dashboard/suppliers',
    caption:
      'Basis data pemasok material, fabrikasi, dan subkontraktor EPC beserta kategori, termin pembayaran, rating performa, dan kepatuhan NPWP.',
  },
  {
    filename: '08-attendance-live-monitor.png',
    title: 'Real-Time SSE Attendance Monitor & Division Chart',
    module: 'M6 · Attendance Monitor',
    role: 'HR_ADMIN',
    route: '/dashboard/attendance',
    caption:
      'Monitor kehadiran real-time lintas 8 divisi menggunakan SSE (/api/attendance/stream), grafik dual-axis anti-tabrakan dengan click-to-filter roster, dan status shift/cuti/hari libur WIB.',
  },
  {
    filename: '09-attendance-monthly-recap.png',
    title: '1-Year Attendance Monthly Recap & CSV Export',
    module: 'M6 · Attendance Recap',
    role: 'HR_ADMIN',
    route: '/dashboard/attendance',
    caption:
      'Rekap absensi bulanan lintas 52 karyawan dengan pemilih 13 periode bergulir (12 bulan tutup buku + MTD), perhitungan keterlambatan, jam lembur PP 35/2021, dan ekspor CSV.',
  },
  {
    filename: '10-absence-field-gate.png',
    title: 'Field Absence Micro-App & 1-Year Personal History',
    module: 'M7 · Absence & Liveness',
    role: 'WORKER',
    route: '/dashboard/absence',
    caption:
      'Antarmuka absensi lapangan pekerja dengan iframe micro-app (4-way liveness + 1:1 face matching + geofencing + offline IndexedDB) dan riwayat pribadi 13 periode dengan dampak gaji.',
  },
  {
    filename: '11-employees-hse-roster.png',
    title: '52-Personnel Manpower & HSE Clearance Roster',
    module: 'M8 · Employees & HSE',
    role: 'HR_ADMIN',
    route: '/dashboard/employees',
    caption:
      'Direktori 52 karyawan lintas 4 site EPC beserta status sertifikat K3/HSE (VALID, EXPIRING_SOON, EXPIRED), reset biometrik wajah 1:1, dan pengelolaan dokumen HRD/PTW.',
  },
  {
    filename: '12-payroll-12m-runs.png',
    title: 'Payroll Command Center & Encrypted Payslips',
    module: 'M9 · Payroll & Slips',
    role: 'HR_ADMIN',
    route: '/dashboard/payroll',
    caption:
      'Eksekusi payroll bulanan terintegrasi absensi (tunjangan site, lembur, potongan alpha, BPJS, PPh 21) dengan slip PDF terenkripsi password DDMMYYYY dan batch dispatch.',
  },
  {
    filename: '13-my-finance-12m-chart.png',
    title: 'My Finance: 12-Month Dual-Axis Earnings & Ledger',
    module: 'M10 · My Finance & Income',
    role: 'ENG_CIVIL',
    route: '/dashboard/finance',
    caption:
      'Dasbor keuangan pribadi dengan toggle 6 Bulan / 12 Bulan (1 Tahun), grafik dual-axis Gaji Pokok vs Take-Home Pay, proyeksi MTD live, rincian slip 12 bulan, dan klaim reimburse.',
  },
  {
    filename: '14-audit-hitl-outbox.png',
    title: 'AI Price Audit, HITL Queue & Webhook Outbox',
    module: 'M11 · Webhook & AI Audit',
    role: 'HR_ADMIN',
    route: '/dashboard/audit',
    caption:
      'Pusat kendali audit operasional menampilkan antrean keputusan Human-in-the-Loop (HITL), WebhookOutbox HMAC-SHA256, log pengiriman email, dan jejak audit sistem dalam waktu WIB.',
  },
  {
    filename: '15-mobile-responsive-finance.png',
    title: 'Mobile Responsive Experience (390×844 Viewport)',
    module: 'Cross-Platform · Mobile UI',
    role: 'WORKER',
    route: '/dashboard/finance',
    caption:
      'Tampilan responsif mobile (390×844) pada halaman My Finance yang menjaga keterbacaan angka tabular-nums, grafik scrollable, dan target sentuh minimal 44×44px.',
  },
];

const ROLE_EMAILS: Record<string, string> = {
  HR_ADMIN: 'hr.admin@ptssa.co.id',
  DIRECTOR: 'director@ptssa.co.id',
  ESTIMATOR: 'estimator@ptssa.co.id',
  PROCUREMENT: 'procurement@ptssa.co.id',
  ENG_CIVIL: 'civil@ptssa.co.id',
  WORKER: 'worker.welder@ptssa.co.id',
};

async function loginContext(context: BrowserContext, role: string): Promise<void> {
  const email = ROLE_EMAILS[role];
  if (!email) throw new Error(`Unknown role ${role}`);
  const res = await context.request.post(`${BASE_URL}/api/auth/login`, {
    data: { email, password: DEMO_PASSWORD },
  });
  if (!res.ok()) {
    throw new Error(`Programmatic login failed for ${role} (${email}): ${res.status()}`);
  }
}

async function settlePage(page: Page, url: string) {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });

  try {
    const desktopCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await desktopCtx.newPage();

    // 1. HR_ADMIN shots
    await loginContext(desktopCtx, 'HR_ADMIN');
    await settlePage(page, `${BASE_URL}/dashboard`);
    await page.screenshot({ path: path.join(OUT_DIR, '01-hr-command-overview.png') });

    await settlePage(page, `${BASE_URL}/dashboard/projects`);
    await page.screenshot({ path: path.join(OUT_DIR, '03-projects-4site-registry.png') });

    await settlePage(page, `${BASE_URL}/dashboard/attendance`);
    await page.screenshot({ path: path.join(OUT_DIR, '08-attendance-live-monitor.png') });

    const recapBtn = page.getByRole('tab', { name: /Rekap Bulanan/i });
    if (await recapBtn.count()) {
      await recapBtn.click();
      await page.waitForTimeout(800);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '09-attendance-monthly-recap.png') });

    await settlePage(page, `${BASE_URL}/dashboard/employees`);
    await page.screenshot({ path: path.join(OUT_DIR, '11-employees-hse-roster.png') });

    await settlePage(page, `${BASE_URL}/dashboard/payroll`);
    await page.screenshot({ path: path.join(OUT_DIR, '12-payroll-12m-runs.png') });

    await settlePage(page, `${BASE_URL}/dashboard/audit`);
    await page.screenshot({ path: path.join(OUT_DIR, '14-audit-hitl-outbox.png') });

    // 2. DIRECTOR shot
    await loginContext(desktopCtx, 'DIRECTOR');
    await settlePage(page, `${BASE_URL}/dashboard`);
    await page.screenshot({ path: path.join(OUT_DIR, '02-director-doa-overview.png') });

    // 3. ESTIMATOR BoQ shots
    await loginContext(desktopCtx, 'ESTIMATOR');
    await settlePage(page, `${BASE_URL}/dashboard/boq`);
    const expandChartBtn = page.getByRole('button', { name: /Tampilkan Grafik/i });
    if (await expandChartBtn.count()) {
      await expandChartBtn.first().click();
      await page.waitForTimeout(500);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '04-boq-rab-recap.png') });

    await page.evaluate(() => window.scrollBy(0, 560));
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, '05-boq-worksheet-items.png') });

    // 4. PROCUREMENT shots
    await loginContext(desktopCtx, 'PROCUREMENT');
    await settlePage(page, `${BASE_URL}/dashboard/procurement`);
    await page.screenshot({ path: path.join(OUT_DIR, '06-procurement-vendor-matrix.png') });

    await settlePage(page, `${BASE_URL}/dashboard/suppliers`);
    await page.screenshot({ path: path.join(OUT_DIR, '07-suppliers-master.png') });

    // 5. ENG_CIVIL Finance 12-month shot
    await loginContext(desktopCtx, 'ENG_CIVIL');
    await settlePage(page, `${BASE_URL}/dashboard/finance`);
    await page.screenshot({ path: path.join(OUT_DIR, '13-my-finance-12m-chart.png') });

    // 6. WORKER Absence shot
    await loginContext(desktopCtx, 'WORKER');
    await settlePage(page, `${BASE_URL}/dashboard/absence`);
    await page.screenshot({ path: path.join(OUT_DIR, '10-absence-field-gate.png') });

    await desktopCtx.close();

    // 7. Mobile Responsive shot (390x844)
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobilePage = await mobileCtx.newPage();
    await loginContext(mobileCtx, 'WORKER');
    await settlePage(mobilePage, `${BASE_URL}/dashboard/finance`);
    await mobilePage.screenshot({ path: path.join(OUT_DIR, '15-mobile-responsive-finance.png') });
    await mobileCtx.close();

    console.log(`Captured ${SHOWCASE_MANIFEST.length} showcase screenshots in ${OUT_DIR}`);
  } finally {
    await browser.close();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Showcase capture failed:', err);
    process.exit(1);
  });
}
