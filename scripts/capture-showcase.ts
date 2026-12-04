import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type BrowserContext, type Page } from 'playwright';

const BASE_URL = (process.env.SHOWCASE_BASE_URL || 'http://127.0.0.1:3110').replace(/\/+$/, '');
const ATTENDANCE_APP_URL = (process.env.ATTENDANCE_APP_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '');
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

export interface FlowDiagramSpec {
  filename: string;
  title: string;
  subtitle: string;
  svg: string;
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
    filename: '09b-attendance-locations-map.png',
    title: 'Geofence Location Registry & Interactive Map Picker',
    module: 'M6 · Attendance Locations',
    role: 'HR_ADMIN',
    route: '/dashboard/attendance',
    caption:
      'Pengelolaan titik koordinat GPS dan radius geofence lokasi absensi site EPC dengan pemilih peta interaktif Leaflet untuk validasi lokasi pekerja lapangan.',
  },
  {
    filename: '10-absence-field-gate.png',
    title: 'Field Absence Micro-App & 1-Year Personal History',
    module: 'M7 · Absence & Liveness',
    role: 'WORKER',
    route: '/dashboard/absence',
    caption:
      'Antarmuka absensi lapangan pekerja dengan iframe micro-app (4-way liveness + 1:1 face matching + geofencing + offline IndexedDB) dan riwayat pribadi 1 tahun dengan dampak gaji.',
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

export const FLOW_DIAGRAMS: FlowDiagramSpec[] = [
  {
    filename: 'flow-a-epc-boq-procurement.png',
    title: 'Alur Bisnis A — Proyek EPC, BoQ Multi-Divisi, MTO-to-PR, RFQ & Persetujuan DOA',
    subtitle: 'Integrasi Perencanaan Biaya Estimator hingga Purchase Order & Kontrol Pagu BoQ',
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" width="1280" height="440" viewBox="0 0 1280 440">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#111111" />
          </marker>
        </defs>
        <rect x="0" y="0" width="1280" height="440" fill="#FFFFFF" />
        <text x="40" y="42" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="#111111">ALUR BISNIS A: ESTIMASI RAB EPC (BOQ) HINGGA PENGADAAN (PR / RFQ / PO) &amp; DOA</text>
        <line x1="40" y1="56" x2="1240" y2="56" stroke="#111111" stroke-width="1.5" />

        <!-- Row 1: Main Linear Chain -->
        <rect x="40" y="95" width="195" height="92" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.5" />
        <text x="137" y="122" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">1. REGISTRASI PROYEK</text>
        <text x="137" y="142" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#333333">HR Admin / Director</text>
        <text x="137" y="160" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Site GPS, IKK Regional, Nilai</text>

        <line x1="235" y1="141" x2="275" y2="141" stroke="#111111" stroke-width="1.5" marker-end="url(#arrow)" />

        <rect x="275" y="95" width="215" height="92" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.5" />
        <text x="382" y="122" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">2. BOQ MULTI-DIVISI</text>
        <text x="382" y="142" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#333333">Estimator (Div I - IV)</text>
        <text x="382" y="160" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Material, Upah, Alat, OHP, PPN 11%</text>

        <line x1="490" y1="141" x2="530" y2="141" stroke="#111111" stroke-width="1.5" marker-end="url(#arrow)" />

        <rect x="530" y="95" width="210" height="92" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.5" />
        <text x="635" y="122" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">3. KONVERSI MTO-TO-PR</text>
        <text x="635" y="142" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#333333">Engineer / Estimator</text>
        <text x="635" y="160" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Cek Sisa Volume &amp; Pagu BoQ</text>

        <line x1="740" y1="141" x2="780" y2="141" stroke="#111111" stroke-width="1.5" marker-end="url(#arrow)" />

        <rect x="780" y="95" width="205" height="92" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.5" />
        <text x="882" y="122" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">4. RFQ &amp; VENDOR MATRIX</text>
        <text x="882" y="142" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#333333">Procurement</text>
        <text x="882" y="160" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Komparasi >= 3 Penawaran Vendor</text>

        <line x1="985" y1="141" x2="1025" y2="141" stroke="#111111" stroke-width="1.5" marker-end="url(#arrow)" />

        <rect x="1025" y="95" width="215" height="92" rx="4" fill="#F4F4F5" stroke="#111111" stroke-width="2" />
        <text x="1132" y="122" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">5. APPROVAL DOA &amp; PO</text>
        <text x="1132" y="142" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#333333">PM (&lt;500Jt) / Director (&gt;=500Jt)</text>
        <text x="1132" y="160" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Terbit PO &amp; Update Serapan</text>

        <!-- Row 2: Control & Feedback Loops -->
        <rect x="275" y="260" width="215" height="84" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.2" stroke-dasharray="5,4" />
        <text x="382" y="287" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="700" fill="#111111">SNAPSHOT REVISI &amp; EXCEL</text>
        <text x="382" y="307" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Rev.0 vs Rev.1 Diff, Import/Export</text>
        <text x="382" y="324" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">.xlsx &amp; Gabung PDF Stirling</text>
        <line x1="382" y1="187" x2="382" y2="260" stroke="#111111" stroke-width="1.2" stroke-dasharray="4,3" marker-end="url(#arrow)" />

        <rect x="530" y="260" width="210" height="84" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.2" stroke-dasharray="5,4" />
        <text x="635" y="287" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="700" fill="#111111">AI PRICE AUDIT &amp; HITL</text>
        <text x="635" y="307" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Sync IKK BPS, Anomali Harga</text>
        <text x="635" y="324" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Manual Lock Oleh Estimator</text>
        <line x1="490" y1="295" x2="530" y2="295" stroke="#111111" stroke-width="1.2" stroke-dasharray="4,3" marker-end="url(#arrow)" />

        <rect x="780" y="260" width="460" height="84" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.2" />
        <text x="1010" y="287" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="700" fill="#111111">KONTROL ANGGARAN &amp; JEJAK AUDIT (WIB)</text>
        <text x="1010" y="307" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Penolakan otomatis jika nilai PR/PO melampaui sisa pagu item BoQ.</text>
        <text x="1010" y="324" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Setiap transisi status memicu AuditLog &amp; WebhookOutbox HMAC-SHA256.</text>
        <line x1="1132" y1="187" x2="1132" y2="260" stroke="#111111" stroke-width="1.2" marker-end="url(#arrow)" />

        <text x="40" y="410" font-family="Arial, sans-serif" font-size="10" fill="#555555">Sumber: Arsitektur Terintegrasi M2 (Projects), M3 (BoQ), M4 (Procurement), M5 (Suppliers), dan M11 (AI Audit &amp; Webhook)</text>
      </svg>
    `,
  },
  {
    filename: 'flow-b-attendance-payroll-finance.png',
    title: 'Alur Bisnis B — Absensi Biometrik Lapangan, Rekap 13 Periode, Payroll & My Finance',
    subtitle: 'Rekonsiliasi Kehadiran Real-Time WIB hingga Slip Gaji PDF Terenkripsi',
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" width="1280" height="440" viewBox="0 0 1280 440">
        <defs>
          <marker id="arrowB" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#111111" />
          </marker>
        </defs>
        <rect x="0" y="0" width="1280" height="440" fill="#FFFFFF" />
        <text x="40" y="42" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="#111111">ALUR BISNIS B: ABSENSI BIOMETRIK LAPANGAN, REKAP 13 PERIODE, PAYROLL &amp; MY FINANCE</text>
        <line x1="40" y1="56" x2="1240" y2="56" stroke="#111111" stroke-width="1.5" />

        <rect x="40" y="95" width="215" height="96" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.5" />
        <text x="147" y="122" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">1. FIELD CHECK-IN/OUT</text>
        <text x="147" y="142" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#333333">Micro-App (:3001) + Iframe</text>
        <text x="147" y="160" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">4-Way Liveness + Face 1:1</text>
        <text x="147" y="175" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">GPS Geofence + Offline Queue</text>

        <line x1="255" y1="143" x2="295" y2="143" stroke="#111111" stroke-width="1.5" marker-end="url(#arrowB)" />

        <rect x="295" y="95" width="215" height="96" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.5" />
        <text x="402" y="122" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">2. SSE LIVE MONITOR</text>
        <text x="402" y="142" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#333333">HR Admin / Site PM</text>
        <text x="402" y="160" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Clock WIB, 18h Shift Pairing</text>
        <text x="402" y="175" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Deteksi Telat &amp; Lembur</text>

        <line x1="510" y1="143" x2="550" y2="143" stroke="#111111" stroke-width="1.5" marker-end="url(#arrowB)" />

        <rect x="550" y="95" width="215" height="96" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.5" />
        <text x="657" y="122" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">3. REKAP 13 PERIODE</text>
        <text x="657" y="142" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#333333">12 Bulan Tutup + MTD</text>
        <text x="657" y="160" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Koreksi Absen, Cuti/PTW,</text>
        <text x="657" y="175" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Lembur PP 35/2021, Alpha</text>

        <line x1="765" y1="143" x2="805" y2="143" stroke="#111111" stroke-width="1.5" marker-end="url(#arrowB)" />

        <rect x="805" y="95" width="210" height="96" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.5" />
        <text x="910" y="122" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">4. PAYROLL RUN</text>
        <text x="910" y="142" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#333333">HR Admin (Batch Engine)</text>
        <text x="910" y="160" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Gapok + Tunj. Site + Lembur</text>
        <text x="910" y="175" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">- Potongan - BPJS - PPh 21</text>

        <line x1="1015" y1="143" x2="1055" y2="143" stroke="#111111" stroke-width="1.5" marker-end="url(#arrowB)" />

        <rect x="1055" y="95" width="185" height="96" rx="4" fill="#F4F4F5" stroke="#111111" stroke-width="2" />
        <text x="1147" y="122" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">5. MY FINANCE</text>
        <text x="1147" y="142" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#333333">52 Karyawan</text>
        <text x="1147" y="160" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Grafik 12 Bulan, MTD Live</text>
        <text x="1147" y="175" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">PDF Slip (Pass: DDMMYYYY)</text>

        <!-- Bottom validation & side flows -->
        <rect x="40" y="265" width="350" height="82" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.2" stroke-dasharray="5,4" />
        <text x="215" y="292" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="700" fill="#111111">ANTI-SPOOFING &amp; GEOFENCE GUARD</text>
        <text x="215" y="311" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Server-issued one-time liveness nonce + jarak Haversine.</text>
        <text x="215" y="328" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Timestamp dikunci oleh server WIB (bukan jam perangkat).</text>
        <line x1="147" y1="191" x2="147" y2="265" stroke="#111111" stroke-width="1.2" stroke-dasharray="4,3" marker-end="url(#arrowB)" />

        <rect x="440" y="265" width="350" height="82" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.2" stroke-dasharray="5,4" />
        <text x="615" y="292" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="700" fill="#111111">REKONSILIASI DAMPAK GAJI OTOMATIS</text>
        <text x="615" y="311" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Setiap menit lembur dan hari alpha di M6/M7 terhubung langsung</text>
        <text x="615" y="328" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">ke baris PayrollItem di M9 dan proyeksi MTD di M10.</text>
        <line x1="657" y1="191" x2="657" y2="265" stroke="#111111" stroke-width="1.2" stroke-dasharray="4,3" marker-end="url(#arrowB)" />

        <rect x="840" y="265" width="400" height="82" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.2" />
        <text x="1040" y="292" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="700" fill="#111111">DISTRIBUSI SLIP &amp; KLAIM REIMBURSE</text>
        <text x="1040" y="311" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Batch dispatch email mencatat status ke EmailDispatchLog.</text>
        <text x="1040" y="328" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Karyawan mengajukan klaim reimburse melalui halaman M10.</text>
        <line x1="910" y1="191" x2="910" y2="265" stroke="#111111" stroke-width="1.2" marker-end="url(#arrowB)" />

        <text x="40" y="410" font-family="Arial, sans-serif" font-size="10" fill="#555555">Sumber: Arsitektur Terintegrasi M6 (Attendance), M7 (Field Absence), M9 (Payroll), dan M10 (My Finance)</text>
      </svg>
    `,
  },
  {
    filename: 'flow-c-hrd-hse-audit.png',
    title: 'Alur Bisnis C — Kepatuhan HRD & K3/HSE, AI Price Audit (HITL) & Webhook Outbox',
    subtitle: 'Tata Kelola Sertifikasi Personel, Keputusan Human-in-the-Loop, dan Audit Trail',
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" width="1280" height="420" viewBox="0 0 1280 420">
        <defs>
          <marker id="arrowC" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#111111" />
          </marker>
        </defs>
        <rect x="0" y="0" width="1280" height="420" fill="#FFFFFF" />
        <text x="40" y="42" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="#111111">ALUR BISNIS C: KEPATUHAN K3/HSE, AI PRICE AUDIT (HITL), DAN WEBHOOK OUTBOX</text>
        <line x1="40" y1="56" x2="1240" y2="56" stroke="#111111" stroke-width="1.5" />

        <!-- Top swimlane: HSE -->
        <rect x="40" y="88" width="260" height="84" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.5" />
        <text x="170" y="114" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">1A. ROSTER &amp; K3/HSE</text>
        <text x="170" y="134" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">52 Karyawan, SIO/Welder/AK3U</text>
        <text x="170" y="151" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Status: VALID / EXPIRING / EXPIRED</text>

        <line x1="300" y1="130" x2="360" y2="130" stroke="#111111" stroke-width="1.5" marker-end="url(#arrowC)" />

        <rect x="360" y="88" width="270" height="84" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.5" />
        <text x="495" y="114" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">2A. PTW &amp; RESET BIOMETRIK</text>
        <text x="495" y="134" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Verifikasi Izin Kerja Lapangan</text>
        <text x="495" y="151" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Reset Enrollment Wajah oleh HR</text>

        <line x1="630" y1="130" x2="690" y2="130" stroke="#111111" stroke-width="1.5" marker-end="url(#arrowC)" />

        <rect x="690" y="88" width="250" height="84" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.5" />
        <text x="815" y="114" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">3A. GATE PENUGASAN SITE</text>
        <text x="815" y="134" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Peringatan Dini Masa Berlaku</text>
        <text x="815" y="151" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Blokir/Eskalasi Pekerja Berisiko</text>

        <!-- Bottom swimlane: AI Audit & Webhook -->
        <rect x="40" y="220" width="260" height="84" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.5" />
        <text x="170" y="246" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">1B. DETEKSI ANOMALI AI</text>
        <text x="170" y="266" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Pembandingan Harga BoQ vs IKK BPS</text>
        <text x="170" y="283" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Flagging Harga di Luar Toleransi</text>

        <line x1="300" y1="262" x2="360" y2="262" stroke="#111111" stroke-width="1.5" marker-end="url(#arrowC)" />

        <rect x="360" y="220" width="270" height="84" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.5" />
        <text x="495" y="246" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">2B. ANTREAN HITL</text>
        <text x="495" y="266" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Human-in-the-Loop Decision Queue</text>
        <text x="495" y="283" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Approve / Override / Manual Lock</text>

        <line x1="630" y1="262" x2="690" y2="262" stroke="#111111" stroke-width="1.5" marker-end="url(#arrowC)" />

        <rect x="690" y="220" width="250" height="84" rx="4" fill="#FFFFFF" stroke="#111111" stroke-width="1.5" />
        <text x="815" y="246" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">3B. WEBHOOK OUTBOX</text>
        <text x="815" y="266" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Antrean Pengiriman Event Eksternal</text>
        <text x="815" y="283" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#555555">Signature HMAC-SHA256 &amp; Retry</text>

        <!-- Shared right-hand sink -->
        <line x1="940" y1="130" x2="995" y2="180" stroke="#111111" stroke-width="1.5" marker-end="url(#arrowC)" />
        <line x1="940" y1="262" x2="995" y2="215" stroke="#111111" stroke-width="1.5" marker-end="url(#arrowC)" />

        <rect x="1000" y="135" width="240" height="124" rx="4" fill="#F4F4F5" stroke="#111111" stroke-width="2" />
        <text x="1120" y="168" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">4. AUDIT LOG &amp;</text>
        <text x="1120" y="185" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#111111">COMPLIANCE TRAIL</text>
        <text x="1120" y="210" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Rekam Aktor, Role, Aksi,</text>
        <text x="1120" y="227" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Payload &amp; Timestamp WIB</text>
        <text x="1120" y="244" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#333333">Siap Audit Eksternal / ISO</text>

        <text x="40" y="385" font-family="Arial, sans-serif" font-size="10" fill="#555555">Sumber: Arsitektur Terintegrasi M8 (Employees &amp; HSE) dan M11 (AI Price Audit, HITL Queue &amp; Webhook Outbox)</text>
      </svg>
    `,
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

async function verifyServerHealth(url: string, label: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Pre-flight failed for ${label} (${url}): HTTP ${res.status}`);
  }
}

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

async function settlePage(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
}

async function renderFlowDiagrams(browser: import('playwright').Browser): Promise<void> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 480 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  for (const spec of FLOW_DIAGRAMS) {
    await page.setContent(
      `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;">${spec.svg}</body></html>`,
      { waitUntil: 'load' }
    );
    const svgEl = page.locator('svg');
    await svgEl.screenshot({ path: path.join(OUT_DIR, spec.filename) });
  }
  await ctx.close();
}

async function main() {
  await verifyServerHealth(`${BASE_URL}/login`, 'Next.js ERP Portal');
  await verifyServerHealth(ATTENDANCE_APP_URL, 'Attendance Micro-App');

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });

  try {
    await renderFlowDiagrams(browser);

    const desktopCtx = await browser.newContext({ viewport: { width: 1440, height: 1080 } });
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

    const locationsTab = page.getByRole('tab', { name: /Lokasi Absensi/i });
    if (await locationsTab.count()) {
      await locationsTab.click();
      await page.waitForTimeout(800);
      const addLocBtn = page.getByRole('button', { name: /Tambah Lokasi Absensi/i });
      if (await addLocBtn.count()) {
        await addLocBtn.first().click();
        await page.waitForTimeout(1200);
      }
    }
    await page.screenshot({ path: path.join(OUT_DIR, '09b-attendance-locations-map.png') });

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
      await page.waitForTimeout(600);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '04-boq-rab-recap.png') });

    const boqTable = page.locator('table').first();
    if (await boqTable.count()) {
      await boqTable.scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy(0, -100));
    } else {
      await page.evaluate(() => window.scrollTo(0, 720));
    }
    await page.waitForTimeout(500);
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
    const twelveMonthBtn = page.getByRole('button', { name: /12 Bulan \(1 Tahun\)/i });
    if (await twelveMonthBtn.count()) {
      await twelveMonthBtn.first().click();
      await page.waitForTimeout(600);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '13-my-finance-12m-chart.png') });

    // 6. WORKER Absence shot (verify iframe loads cleanly without Internal Server Error)
    await loginContext(desktopCtx, 'WORKER');
    await settlePage(page, `${BASE_URL}/dashboard/absence`);
    const iframeHandle = await page.locator('iframe').first().elementHandle();
    if (!iframeHandle) {
      throw new Error('Expected attendance micro-app iframe on /dashboard/absence');
    }
    const frame = await iframeHandle.contentFrame();
    if (!frame) {
      throw new Error('Attendance micro-app iframe has no contentFrame');
    }
    await frame.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    const frameText = await frame.locator('body').innerText();
    if (frameText.includes('Internal Server Error')) {
      throw new Error('Attendance micro-app iframe rendered Internal Server Error');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '10-absence-field-gate.png') });

    await desktopCtx.close();

    // 7. Mobile Responsive shot (390x844)
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobilePage = await mobileCtx.newPage();
    await loginContext(mobileCtx, 'WORKER');
    await settlePage(mobilePage, `${BASE_URL}/dashboard/finance`);
    await mobilePage.screenshot({ path: path.join(OUT_DIR, '15-mobile-responsive-finance.png') });
    await mobileCtx.close();

    console.log(
      `Captured ${SHOWCASE_MANIFEST.length} showcase screenshots and ${FLOW_DIAGRAMS.length} flow diagrams in ${OUT_DIR}`
    );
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
