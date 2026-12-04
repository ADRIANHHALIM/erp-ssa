import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { FLOW_DIAGRAMS, SHOWCASE_MANIFEST } from './capture-showcase';
import { formatWibTimestamp } from '../lib/worldTime';

const TMP_DIR = path.join(process.cwd(), '.showcase-tmp');
const OUT_DOCX = path.join(
  process.cwd(),
  'docs',
  'PT-SSA-EPC-Operations-Portal-Showcase.docx'
);

interface ModuleSopDetail {
  purpose: string;
  steps: string[];
  controls: string;
}

const MODULE_SOP_MAP: Record<string, ModuleSopDetail> = {
  '01-hr-command-overview.png': {
    purpose:
      'Menjadi pusat kendali harian bagi HR & Central Admin untuk memantau ketersediaan manpower lintas 4 site EPC, status kepatuhan K3/HSE, serta rasio penyerapan anggaran PO terhadap nilai proyek dalam waktu WIB otoritatif.',
    steps: [
      'Buka menu Overview (/dashboard) setelah login sebagai HR_ADMIN.',
      'Periksa jam dunia WIB live di header untuk memastikan seluruh metrik sinkron dengan tanggal operasional hari ini.',
      'Amati kartu KPI Manpower Aktif, Sertifikat HSE Akan Kedaluwarsa, dan Anomali Absensi.',
      'Hover atau klik batang grafik Ringkasan Anggaran Proyek & Serapan PO untuk membandingkan pagu kontrak dengan realisasi PO.',
      'Gunakan tombol cepat menuju modul Attendance, Employees, atau Payroll apabila ditemukan deviasi.',
    ],
    controls:
      'Data agregasi dihitung di server menggunakan zona waktu Asia/Jakarta; akses KPI lintas-site dibatasi hanya untuk HR_ADMIN dan DIRECTOR.',
  },
  '02-director-doa-overview.png': {
    purpose:
      'Memberikan visibilitas eksekutif kepada Project Director terhadap antrean persetujuan Delegation of Authority (DOA >= Rp 500 Juta), status Master BoQ 4 divisi, dan serapan anggaran per proyek.',
    steps: [
      'Masuk ke Executive Portal (/dashboard) menggunakan kredensial DIRECTOR.',
      'Tinjau antrean PR/PO bernilai >= Rp 500 Juta yang menunggu persetujuan tingkat Direktur.',
      'Klik salah satu proyek pada grafik serapan anggaran untuk berpindah fokus proyek secara instan.',
      'Evaluasi deviasi antara estimasi BoQ dan komitmen PO berjalan sebelum memberikan persetujuan.',
      'Lanjutkan ke modul Procurement atau Audit bila diperlukan penelusuran dokumen RFQ/vendor.',
    ],
    controls:
      'Segregation of Duties (SoD) memisahkan pembuat PR/PO (Procurement/Engineer) dari pemberi persetujuan akhir DOA (Director).',
  },
  '03-projects-4site-registry.png': {
    purpose:
      'Mengelola master data 4 site EPC PT SSA (Workshop Cikande, PLTU Batang Unit 2, Kilang Balikpapan RDMP, dan Smelter Morowali) termasuk koordinat GPS geofence dan indeks kemahalan regional (IKK).',
    steps: [
      'Buka menu Projects (/dashboard/projects).',
      'Pilih proyek aktif untuk melihat detail nilai kontrak, manajer proyek, dan indeks kemahalan wilayah.',
      'Verifikasi koordinat latitude/longitude serta radius geofence (meter) untuk validasi absensi lapangan.',
      'Perbarui parameter proyek atau tambah site baru bila ada kontrak EPC baru.',
      'Simpan perubahan untuk langsung menyinkronkan aturan geofence dan faktor harga BoQ.',
    ],
    controls:
      'Perubahan radius geofence dan nilai kontrak dicatat otomatis pada AuditLog beserta aktor dan timestamp WIB.',
  },
  '04-boq-rab-recap.png': {
    purpose:
      'Menyajikan Rekapitulasi RAB EPC Grade 7 yang memisahkan Direct Cost (Divisi I–III), Indirect/HSE & Mobilisasi (Divisi IV), sewa alat berat, OHP %, Contingency %, DPP, dan PPN 11%.',
    steps: [
      'Buka modul Multi-Division BoQ (/dashboard/boq) sebagai ESTIMATOR.',
      'Pilih proyek EPC pada pemilih proyek di bagian atas halaman.',
      'Tinjau blok Rekapitulasi RAB untuk memeriksa komposisi Material, Upah, Equipment, OHP %, dan Contingency %.',
      'Klik "Tampilkan Grafik" untuk melihat visualisasi proporsi biaya antar-divisi.',
      'Gunakan tombol Revision Snapshot (Rev.0 vs Rev.1) untuk membandingkan perubahan nilai RAB antar-revisi.',
    ],
    controls:
      'Rumus perhitungan RAB terpusat di lib/boqPricing.ts; item yang sudah di-lock manual oleh Estimator dilindungi dari penimpaan otomatis sinkronisasi IKK BPS.',
  },
  '05-boq-worksheet-items.png': {
    purpose:
      'Menyediakan lembar kerja detail BoQ per divisi untuk mengelola volume MTO, harga satuan Material/Upah/Equipment, konversi parsial MTO-to-PR, serta import/export Excel (.xlsx).',
    steps: [
      'Gulir ke bagian Worksheet BoQ pada /dashboard/boq dan pilih tab divisi (Divisi I–IV).',
      'Gunakan kotak pencarian atau filter kategori untuk menemukan baris pekerjaan tertentu.',
      'Klik "Unduh Template" atau "Import Excel" untuk mengunggah daftar item secara massal dengan validasi dry-run.',
      'Pantau badge "Procured MTO" pada setiap baris untuk mengetahui sisa volume yang belum dibuatkan Purchase Request.',
      'Gunakan aksi "Convert to PR" untuk menerbitkan PR tanpa melebihi sisa pagu dan volume item BoQ.',
    ],
    controls:
      'Server menolak konversi MTO-to-PR apabila kuantitas atau estimasi biaya melebihi sisa pagu BoQ yang tersedia.',
  },
  '06-procurement-vendor-matrix.png': {
    purpose:
      'Mengelola siklus pengadaan material dan jasa subkontraktor mulai dari Purchase Request (PR), perbandingan penawaran vendor (RFQ Matrix), hingga persetujuan DOA dan penerbitan PO.',
    steps: [
      'Buka modul Procurement (/dashboard/procurement) sebagai PROCUREMENT atau APPROVER.',
      'Pilih PR aktif untuk meninjau item MTO yang terhubung dengan pagu BoQ.',
      'Bandingkan minimal tiga penawaran vendor pada RFQ Matrix; sistem menandai harga terendah secara otomatis.',
      'Periksa selisih nilai penawaran terhadap pagu BoQ sebelum mengajukan persetujuan.',
      'Terbitkan PO setelah persetujuan DOA (PM < Rp 500 Juta, Director >= Rp 500 Juta) terpenuhi.',
    ],
    controls:
      'Validasi batas wewenang DOA ditegakkan di API; transaksi di atas pagu BoQ memerlukan eskalasi atau revisi BoQ terlebih dahulu.',
  },
  '07-suppliers-master.png': {
    purpose:
      'Menyimpan basis data pemasok material, fabrikasi, dan subkontraktor EPC yang terverifikasi lengkap dengan kategori komoditas, NPWP, termin pembayaran, dan rating performa.',
    steps: [
      'Akses menu Suppliers (/dashboard/suppliers).',
      'Gunakan pencarian atau filter kategori untuk meninjau daftar vendor aktif.',
      'Klik tambah/edit pemasok untuk memperbarui NPWP, kontak PIC, dan termin pembayaran (NET 30/45/60).',
      'Pantau skor performa pengiriman dan kualitas sebelum mengundang vendor ke RFQ baru.',
      'Nonaktifkan vendor yang tidak memenuhi kepatuhan pajak atau K3.',
    ],
    controls:
      'Hanya PROCUREMENT dan HR_ADMIN yang dapat memodifikasi master pemasok; setiap perubahan tercatat di jejak audit.',
  },
  '08-attendance-live-monitor.png': {
    purpose:
      'Memantau kehadiran pekerja lapangan dan staf kantor secara real-time lintas 8 divisi melalui Server-Sent Events (SSE) dengan deteksi keterlambatan, lembur, dan status libur WIB.',
    steps: [
      'Buka Attendance Monitor (/dashboard/attendance) sebagai HR_ADMIN.',
      'Pantau stream status kehadiran hari ini yang diperbarui otomatis melalui /api/attendance/stream.',
      'Gunakan grafik dual-axis per divisi dan klik salah satu batang divisi untuk memfilter daftar personel di bawahnya.',
      'Periksa indikator jam masuk WIB, durasi keterlambatan (lateMinutes), dan pasangan shift lintas-tengah malam (18 jam).',
      'Tindak lanjuti pengajuan koreksi absensi atau cuti/PTW langsung dari panel terkait.',
    ],
    controls:
      'Seluruh perhitungan telat dan lembur dilakukan di server menggunakan jam WIB otoritatif sehingga kebal terhadap manipulasi jam perangkat.',
  },
  '09-attendance-monthly-recap.png': {
    purpose:
      'Menyajikan rekapitulasi absensi bulanan seluruh 52 karyawan selama 13 periode bergulir (12 bulan tutup buku + MTD live) sebagai dasar perhitungan lembur PP 35/2021 dan potongan alpha.',
    steps: [
      'Pada halaman Attendance (/dashboard/attendance), klik tab "Rekap Bulanan".',
      'Pilih periode bulan (12 bulan historis atau bulan berjalan MTD) dan filter divisi/site bila diperlukan.',
      'Periksa kolom Hari Hadir, Telat (menit), Jam Lembur, Izin/Cuti, dan Alpha untuk setiap karyawan.',
      'Gunakan tombol "Export CSV" untuk mengunduh lembar kerja rekonsiliasi kehadiran.',
      'Pastikan seluruh koreksi absen berstatus disetujui sebelum menjalankan Payroll Run.',
    ],
    controls:
      'Data rekap menggunakan indeks komposit PostgreSQL dan agregasi server-side sehingga responsif di bawah 50ms untuk 25.000+ log.',
  },
  '09b-attendance-locations-map.png': {
    purpose:
      'Mengatur titik koordinat GPS dan radius geofence lokasi absensi site EPC menggunakan peta interaktif agar pekerja hanya dapat melakukan check-in di area kerja resmi.',
    steps: [
      'Pada halaman Attendance (/dashboard/attendance), buka tab "Lokasi Absensi".',
      'Klik "Tambah Lokasi Absensi" atau pilih lokasi eksisting untuk membuka modal editor.',
      'Klik titik pada peta interaktif Leaflet untuk menetapkan koordinat Latitude dan Longitude secara presisi.',
      'Atur radius geofence (dalam meter) dan kaitkan dengan proyek EPC yang sesuai.',
      'Simpan konfigurasi lokasi agar langsung berlaku pada micro-app absensi lapangan.',
    ],
    controls:
      'Validasi jarak Haversine dijalankan di API /api/attendance/check-in terhadap koordinat lokasi aktif yang tersimpan di database.',
  },
  '10-absence-field-gate.png': {
    purpose:
      'Memfasilitasi pekerja lapangan melakukan check-in/check-out biometrik melalui micro-app terintegrasi (4-way liveness + 1:1 face matching + geofencing) serta melihat riwayat pribadi 1 tahun.',
    steps: [
      'Pekerja membuka menu Absence (/dashboard/absence) setelah login ke portal.',
      'Di dalam iframe micro-app (:3001), izinkan akses kamera dan GPS perangkat.',
      'Ikuti tantangan liveness acak 4 arah dari server untuk verifikasi wajah 1:1.',
      'Tekan Check-In atau Check-Out; jika sinyal site lemah, log tersimpan di antrean offline IndexedDB untuk disinkronkan otomatis.',
      'Gulir ke panel "Riwayat Absence Pribadi (1 Tahun)" untuk memeriksa log harian serta estimasi dampak lembur/potongan pada gaji.',
    ],
    controls:
      'One-time liveness nonce diterbitkan server dan kedaluwarsa setelah sekali pakai untuk mencegah replay attack atau foto statis.',
  },
  '11-employees-hse-roster.png': {
    purpose:
      'Mengelola direktori 52 karyawan lintas 4 site EPC beserta validitas sertifikat K3/HSE (SIO, Welder, AK3U), status Permit-to-Work (PTW), dan pengaturan ulang biometrik wajah.',
    steps: [
      'Buka menu Employees & HSE (/dashboard/employees) sebagai HR_ADMIN.',
      'Filter karyawan berdasarkan site penugasan, divisi, atau status sertifikat K3 (VALID, EXPIRING_SOON, EXPIRED).',
      'Buka detail karyawan untuk memperbarui masa berlaku sertifikat K3 atau mengunggah dokumen HRD.',
      'Gunakan aksi "Reset Biometrik" apabila pekerja mengganti perangkat atau mengalami kendala pengenalan wajah.',
      'Pantau indikator peringatan dini sebelum menerbitkan surat tugas ke site berisiko tinggi.',
    ],
    controls:
      'Akses mutasi data karyawan, sertifikat K3, dan reset biometrik dibatasi khusus untuk HR_ADMIN dan tercatat pada AuditLog.',
  },
  '12-payroll-12m-runs.png': {
    purpose:
      'Mengotomatisasi perhitungan gaji bulanan berbasis data absensi aktual (gaji pokok, tunjangan site, lembur PP 35/2021, potongan alpha, BPJS, PPh 21) serta menerbitkan slip PDF terenkripsi.',
    steps: [
      'Buka menu Payroll & Slips (/dashboard/payroll) sebagai HR_ADMIN.',
      'Pilih periode bulan atau buat Payroll Run baru untuk mengkalkulasi 52 karyawan secara otomatis.',
      'Review rincian per karyawan (lembur, potongan telat/alpha, PPh 21) sebelum mengunci status run.',
      'Jalankan "Batch Dispatch" untuk mengirim notifikasi dan mencatat status ke EmailDispatchLog.',
      'Verifikasi unduhan slip gaji PDF yang terproteksi password tanggal lahir karyawan (DDMMYYYY).',
    ],
    controls:
      'Slip PDF dienkripsi di server menggunakan pola DDMMYYYY sehingga hanya pemilik data atau HR berwenang yang dapat membukanya.',
  },
  '13-my-finance-12m-chart.png': {
    purpose:
      'Memberikan transparansi kompensasi bagi seluruh 52 karyawan melalui grafik dual-axis 6 Bulan / 12 Bulan (1 Tahun), proyeksi penghasilan MTD berjalan, rincian slip gaji, dan pengajuan reimburse.',
    steps: [
      'Buka menu My Finance (/dashboard/finance) menggunakan akun karyawan atau engineer.',
      'Klik toggle "12 Bulan (1 Tahun)" untuk menampilkan tren Gaji Pokok vs Take-Home Pay selama 1 tahun penuh.',
      'Amati kartu proyeksi MTD Live yang menghitung estimasi lembur dan potongan berjalan sebelum tutup buku.',
      'Unduh PDF slip gaji bulan tertentu dari daftar ledger 12 bulan dengan password DDMMYYYY.',
      'Gunakan formulir Klaim Reimburse untuk mengajukan penggantian biaya operasional atau perjalanan dinas.',
    ],
    controls:
      'Endpoint /api/finance memvalidasi kepemilikan sesi user sehingga setiap karyawan hanya dapat melihat slip dan klaim miliknya sendiri.',
  },
  '14-audit-hitl-outbox.png': {
    purpose:
      'Menyediakan pusat kendali tata kelola untuk meninjau antrean keputusan Human-in-the-Loop (HITL) dari AI Price Audit, memantau WebhookOutbox HMAC-SHA256, log email, dan AuditLog WIB.',
    steps: [
      'Buka menu Audit & Webhook (/dashboard/audit) sebagai HR_ADMIN atau DIRECTOR.',
      'Periksa tab Antrean HITL untuk meninjau item BoQ yang ditandai anomali oleh AI Price Audit.',
      'Setujui, tolak, atau kunci harga manual (Manual Lock) agar keputusan tercatat permanen.',
      'Beralih ke tab Webhook Outbox & Email Log untuk memverifikasi status pengiriman event eksternal bertanda tangan HMAC-SHA256.',
      'Telusuri AuditLog lengkap berdasarkan aktor, modul, dan rentang tanggal WIB.',
    ],
    controls:
      'Payload webhook ditandatangani dengan HMAC-SHA256 dan mendukung mekanisme retry aman tanpa duplikasi transaksi.',
  },
  '15-mobile-responsive-finance.png': {
    purpose:
      'Memastikan pekerja lapangan dan supervisor site dapat mengakses informasi keuangan, slip gaji, dan absensi secara nyaman melalui ponsel (viewport 390×844) tanpa elemen terpotong.',
    steps: [
      'Akses portal melalui peramban ponsel dan buka menu My Finance (/dashboard/finance).',
      'Gunakan navigasi bawah/drawer yang dioptimalkan untuk sentuhan jari minimal 44×44px.',
      'Geser secara horizontal pada tabel atau grafik apabila diperlukan tanpa merusak tata letak halaman utama.',
      'Periksa ringkasan proyeksi MTD dan status klaim reimburse dalam format angka tabular-nums yang sejajar.',
      'Unduh slip gaji langsung ke perangkat seluler bila dibutuhkan untuk keperluan administrasi.',
    ],
    controls:
      'Seluruh komponen UI mengikuti standar kontras WCAG AA dan bebas horizontal overflow pada lebar layar 390px.',
  },
};

function makeCell(text: string, bold = false, fillHex?: string): TableCell {
  return new TableCell({
    shading: fillHex ? { type: ShadingType.CLEAR, fill: fillHex } : undefined,
    margins: { top: 90, bottom: 90, left: 130, right: 130 },
    children: [
      new Paragraph({
        children: [
          new TextRun({
            text,
            bold,
            size: 19,
            color: '14171A',
            font: 'Calibri',
          }),
        ],
      }),
    ],
  });
}

function makeTableBorders() {
  return {
    top: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
    bottom: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
    left: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
    right: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
    insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
    insideVertical: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
  };
}

function makeBorderedImageBox(imgBuf: Buffer, width: number, height: number): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
      left: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
      right: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            margins: { top: 100, bottom: 100, left: 100, right: 100 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new ImageRun({
                    data: imgBuf,
                    transformation: { width, height },
                    type: 'png',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function makeSectionBanner(tag: string, title: string, intro: string): Paragraph[] {
  return [
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: tag.toUpperCase(),
          bold: true,
          size: 18,
          color: 'B83509',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: title,
          bold: true,
          size: 32,
          color: '14171A',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: intro,
          size: 21,
          color: '334155',
          font: 'Calibri',
        }),
      ],
    }),
  ];
}

async function main() {
  for (const item of SHOWCASE_MANIFEST) {
    const imgPath = path.join(TMP_DIR, item.filename);
    if (!fs.existsSync(imgPath)) {
      throw new Error(`Missing screenshot: ${imgPath}. Run capture-showcase.ts first.`);
    }
  }
  for (const flow of FLOW_DIAGRAMS) {
    const flowPath = path.join(TMP_DIR, flow.filename);
    if (!fs.existsSync(flowPath)) {
      throw new Error(`Missing flow diagram: ${flowPath}. Run capture-showcase.ts first.`);
    }
  }

  const generatedLabel = formatWibTimestamp(new Date());
  const logoPath = path.join(process.cwd(), 'public', 'ssa-logo.jpeg');
  const hasLogo = fs.existsSync(logoPath);

  const coverChildren: Paragraph[] = [];
  if (hasLogo) {
    coverChildren.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { after: 200 },
        children: [
          new ImageRun({
            data: fs.readFileSync(logoPath),
            transformation: { width: 88, height: 88 },
            type: 'jpg',
          }),
        ],
      })
    );
  }

  coverChildren.push(
    new Paragraph({
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: 'PT SEPULUH SUMBER ANUGERAH (EPC GRADE 7)',
          bold: true,
          size: 22,
          color: 'B83509',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      heading: HeadingLevel.TITLE,
      spacing: { after: 180 },
      children: [
        new TextRun({
          text: 'EPC Operations Portal — Executive Showcase & Panduan Alur Bisnis',
          bold: true,
          size: 46,
          color: '14171A',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 300 },
      children: [
        new TextRun({
          text: 'Dokumentasi resmi arsitektur operasional, matriks hak akses 8 portal, diagram alur bisnis end-to-end, serta panduan langkah penggunaan seluruh 11 modul bisnis PT SSA berbasis waktu otoritatif WIB.',
          size: 22,
          color: '4B555E',
          font: 'Calibri',
        }),
      ],
    })
  );

  const metaTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: makeTableBorders(),
    rows: [
      new TableRow({
        children: [makeCell('Parameter', true, 'FFF7ED'), makeCell('Nilai Terverifikasi', true, 'FFF7ED')],
      }),
      new TableRow({
        children: [makeCell('Tanggal Pembuatan (WIB)', true), makeCell(generatedLabel)],
      }),
      new TableRow({
        children: [makeCell('Cakupan Sistem', true), makeCell('11 Modul Bisnis · 8 Portal Divisi · 4 Site EPC · Micro-App Biometrik')],
      }),
      new TableRow({
        children: [makeCell('Skala Data Simulasi Bersih', true), makeCell('52 User · 12 Bulan Tutup Buku + Live MTD · 624 Payslip · 25.000+ Log Absensi')],
      }),
      new TableRow({
        children: [makeCell('Jam Referensi & Keamanan', true), makeCell('Asia/Jakarta (WIB) Server-Authoritative · RBAC + SoD · HMAC-SHA256 Webhook')],
      }),
    ],
  });

  // Bab 1: RBAC 8 Portal & Segregation of Duties
  const rbacIntro = makeSectionBanner(
    'Bab 1 · Tata Kelola Akses',
    'Matriks Hak Akses (RBAC 8 Portal) & Segregation of Duties',
    'Portal PT SSA membagi kewenangan operasional ke dalam 8 portal peran (role) untuk menjamin pemisahan tugas (Segregation of Duties) antara perencana biaya, pelaksana pengadaan, pemberi persetujuan DOA, dan pengelola SDM/payroll.'
  );

  const rbacRows = [
    ['HR_ADMIN', 'HR & Central Admin', 'M1, M2, M6, M8, M9, M10, M11', 'Kelola 52 karyawan, geofence, rekap absensi, payroll run & audit trail; tidak dapat menyetujui PO proyek.'],
    ['DIRECTOR', 'Project Director', 'M1, M2, M3, M4, M9, M10, M11', 'Otoritas akhir persetujuan DOA (>= Rp 500 Juta) dan pengawasan serapan anggaran lintas 4 site EPC.'],
    ['ESTIMATOR', 'Estimator & Cost Control', 'M1, M2, M3, M10', 'Menyusun RAB BoQ 4 divisi, OHP/PPN, snapshot revisi, MTO-to-PR, dan Manual Lock harga IKK BPS.'],
    ['PROCUREMENT', 'Procurement & Vendor', 'M1, M4, M5, M10', 'Mengelola RFQ Matrix (>= 3 vendor), master supplier, dan penerbitan PO sesuai pagu BoQ.'],
    ['ENG_CIVIL', 'Civil Engineering', 'M1, M2, M3, M4, M7, M10', 'Inisiasi kebutuhan material/MTO Divisi I–II serta pemantauan progres & keuangan pribadi.'],
    ['ENG_MECH', 'Mechanical & Piping', 'M1, M2, M3, M4, M7, M10', 'Inisiasi kebutuhan fabrikasi & peralatan Divisi III serta absensi/keuangan pribadi.'],
    ['ENG_ELEC', 'Electrical & Instrument', 'M1, M2, M3, M4, M7, M10', 'Inisiasi kebutuhan kelistrikan & instrumentasi serta absensi/keuangan pribadi.'],
    ['WORKER', 'Field Worker / Crew', 'M7, M10', 'Akses terbatas pada Check-In/Out biometrik lapangan, riwayat absensi pribadi, slip gaji, dan klaim reimburse.'],
  ];

  const rbacTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: makeTableBorders(),
    rows: [
      new TableRow({
        children: [
          makeCell('Role', true, 'F1F5F9'),
          makeCell('Portal', true, 'F1F5F9'),
          makeCell('Modul Aktif', true, 'F1F5F9'),
          makeCell('Tanggung Jawab & Batasan SoD', true, 'F1F5F9'),
        ],
      }),
      ...rbacRows.map(
        ([role, portal, mods, desc]) =>
          new TableRow({
            children: [makeCell(role, true), makeCell(portal), makeCell(mods), makeCell(desc)],
          })
      ),
    ],
  });

  // Bab 2: 3 Alur Bisnis End-to-End
  const flowSections: Array<Paragraph | Table> = [];
  const flowStageTables: Array<{ rows: string[][] }> = [
    {
      rows: [
        ['1. Registrasi Proyek', 'HR_ADMIN / DIRECTOR', 'M2 · Projects', 'Koordinat GPS site, radius geofence, nilai kontrak, IKK wilayah'],
        ['2. Penyusunan BoQ', 'ESTIMATOR', 'M3 · BoQ', 'Item Material/Upah/Alat Div I–IV, OHP %, Contingency %, PPN 11%, Rev.0/Rev.1'],
        ['3. Konversi MTO-to-PR', 'ENG_* / ESTIMATOR', 'M3 -> M4', 'Validasi sisa volume & pagu BoQ sebelum menerbitkan Purchase Request'],
        ['4. RFQ & Vendor Matrix', 'PROCUREMENT', 'M4 & M5', 'Komparasi minimal 3 penawaran supplier terverifikasi dan evaluasi selisih pagu'],
        ['5. Persetujuan DOA & PO', 'PM / DIRECTOR', 'M4 & M11', 'Approval bertingkat (<500Jt PM, >=500Jt Director), terbit PO, update serapan & AuditLog'],
      ],
    },
    {
      rows: [
        ['1. Field Check-In/Out', 'WORKER / ENG_*', 'M7 · Absence', '4-way liveness nonce + 1:1 face matching + Haversine geofence + antrean IndexedDB'],
        ['2. Live SSE Monitor', 'HR_ADMIN', 'M6 · Attendance', 'Streaming log real-time WIB, 18h shift pairing, deteksi telat & lembur'],
        ['3. Rekap 13 Periode', 'HR_ADMIN', 'M6 · Recap', 'Agregasi 12 bulan tutup buku + MTD live, koreksi absen, lembur PP 35/2021, alpha'],
        ['4. Payroll Engine', 'HR_ADMIN', 'M9 · Payroll', 'Kalkulasi Gapok, tunjangan site, lembur, BPJS, PPh 21, dan batch dispatch email'],
        ['5. My Finance', '52 Karyawan', 'M10 · Finance', 'Grafik 12 bulan dual-axis, proyeksi MTD live, unduh slip PDF (pass: DDMMYYYY)'],
      ],
    },
    {
      rows: [
        ['1A. Roster & Sertifikat K3', 'HR_ADMIN', 'M8 · Employees', 'Pemantauan SIO/Welder/AK3U (VALID, EXPIRING_SOON, EXPIRED) lintas 52 personel'],
        ['2A. PTW & Biometrik', 'HR_ADMIN', 'M8 · Employees', 'Verifikasi dokumen izin kerja lapangan dan reset enrollment wajah 1:1 bila perlu'],
        ['1B. AI Price Audit', 'System / ESTIMATOR', 'M11 · Audit', 'Deteksi anomali harga BoQ terhadap referensi IKK BPS di luar ambang batas'],
        ['2B. Antrean HITL', 'ESTIMATOR / HR_ADMIN', 'M11 · Audit', 'Keputusan Human-in-the-Loop (Approve / Override / Manual Lock)'],
        ['3. Webhook & AuditLog', 'System / DIRECTOR', 'M11 · Audit', 'Pengiriman event eksternal HMAC-SHA256 dan pencatatan jejak audit WIB'],
      ],
    },
  ];

  FLOW_DIAGRAMS.forEach((flow, idx) => {
    const flowPath = path.join(TMP_DIR, flow.filename);
    const flowBuf = fs.readFileSync(flowPath);

    flowSections.push(
      ...makeSectionBanner(
        `Bab 2.${idx + 1} · Alur Bisnis End-to-End`,
        flow.title,
        flow.subtitle
      ),
      makeBorderedImageBox(flowBuf, 620, 213),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 80, after: 180 },
        children: [
          new TextRun({
            text: `Gambar 2.${idx + 1} — ${flow.title}`,
            italics: true,
            size: 18,
            color: '475569',
            font: 'Calibri',
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: makeTableBorders(),
        rows: [
          new TableRow({
            children: [
              makeCell('Tahap', true, 'F1F5F9'),
              makeCell('Aktor / Role', true, 'F1F5F9'),
              makeCell('Modul', true, 'F1F5F9'),
              makeCell('Mekanisme & Kontrol Utama', true, 'F1F5F9'),
            ],
          }),
          ...flowStageTables[idx].rows.map(
            ([stage, actor, mod, detail]) =>
              new TableRow({
                children: [makeCell(stage, true), makeCell(actor), makeCell(mod), makeCell(detail)],
              })
          ),
        ],
      })
    );
  });

  // Bab 3: Alur Penggunaan Aplikasi per Modul
  const featureSections: Array<Paragraph | Table> = [];
  SHOWCASE_MANIFEST.forEach((item, idx) => {
    const imgPath = path.join(TMP_DIR, item.filename);
    const imgBuf = fs.readFileSync(imgPath);
    const isMobile = item.filename.includes('mobile');
    const sop = MODULE_SOP_MAP[item.filename];

    featureSections.push(
      new Paragraph({ children: [new PageBreak()] }),
      new Paragraph({
        spacing: { after: 50 },
        children: [
          new TextRun({
            text: `BAB 3 · PANDUAN MODUL (${String(idx + 1).padStart(2, '0')}/${SHOWCASE_MANIFEST.length}) · ${item.module.toUpperCase()}`,
            bold: true,
            size: 18,
            color: 'B83509',
            font: 'Calibri',
          }),
        ],
      }),
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: item.title,
            bold: true,
            size: 29,
            color: '14171A',
            font: 'Calibri',
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 120 },
        children: [
          new TextRun({
            text: `Role: ${item.role}  |  Route: ${item.route}`,
            size: 18,
            color: '4B555E',
            font: 'Consolas',
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 80 },
        children: [
          new TextRun({ text: 'Tujuan & Keterkaitan Bisnis: ', bold: true, size: 20, color: '14171A', font: 'Calibri' }),
          new TextRun({ text: sop?.purpose || item.caption, size: 20, color: '1E293B', font: 'Calibri' }),
        ],
      }),
      new Paragraph({
        spacing: { after: 50 },
        children: [
          new TextRun({ text: 'Langkah Penggunaan Aplikasi:', bold: true, size: 20, color: '14171A', font: 'Calibri' }),
        ],
      }),
      ...(sop?.steps || [item.caption]).map(
        (stepText, sIdx) =>
          new Paragraph({
            spacing: { after: 35 },
            indent: { left: 260 },
            children: [
              new TextRun({
                text: `${sIdx + 1}. ${stepText}`,
                size: 19,
                color: '334155',
                font: 'Calibri',
              }),
            ],
          })
      ),
      new Paragraph({
        spacing: { before: 60, after: 140 },
        children: [
          new TextRun({ text: 'Validasi & Kontrol Keamanan: ', bold: true, size: 19, color: '14171A', font: 'Calibri' }),
          new TextRun({ text: sop?.controls || 'Terlindungi RBAC dan dicatat pada AuditLog WIB.', size: 19, color: '334155', font: 'Calibri' }),
        ],
      }),
      makeBorderedImageBox(
        imgBuf,
        isMobile ? 225 : 590,
        isMobile ? 487 : 442
      ),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 70 },
        children: [
          new TextRun({
            text: `Gambar 3.${idx + 1} — ${item.title} (${item.route})`,
            italics: true,
            size: 18,
            color: '475569',
            font: 'Calibri',
          }),
        ],
      })
    );
  });

  // Bab 4: Kesiapan Migrasi Proxmox VE
  const proxmoxIntro = makeSectionBanner(
    'Bab 4 · Infrastruktur & Deployment',
    'Kesiapan Migrasi Infrastruktur Proxmox VE',
    'Seluruh layanan PT SSA EPC Operations Portal dirancang portabel berbasis container/systemd dan siap dijalankan di klaster Proxmox VE internal perusahaan dengan isolasi jaringan dan sinkronisasi waktu WIB yang ketat.'
  );

  const proxmoxTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: makeTableBorders(),
    rows: [
      new TableRow({
        children: [
          makeCell('Komponen', true, 'F1F5F9'),
          makeCell('Spesifikasi Target Proxmox VE', true, 'F1F5F9'),
          makeCell('Verifikasi Operasional', true, 'F1F5F9'),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Portal Utama (Next.js)', true),
          makeCell('LXC/VM Node.js 22 LTS (port 3000/3110) di balik reverse proxy TLS'),
          makeCell('Production build terverifikasi tanpa error; env ATTENDANCE_APP_URL terkonfigurasi'),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Attendance Micro-App', true),
          makeCell('LXC/VM Node.js (:3001) melayani /dashboard/absence iframe & @vladmandic/human'),
          makeCell('Health check HTTP 200 aktif; kamera/liveness dan antrean offline IndexedDB berjalan'),
        ],
      }),
      new TableRow({
        children: [
          makeCell('PostgreSQL 16 + Prisma', true),
          makeCell('VM Database terdedikasi dengan backup harian pg_dump terenkripsi'),
          makeCell('Skema tersinkronisasi; indeks komposit absensi & payroll aktif (<50ms query)'),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Stirling-PDF & Dokumen', true),
          makeCell('Container Stirling-PDF internal untuk penggabungan PDF BoQ & proteksi slip gaji'),
          makeCell('Enkripsi slip gaji DDMMYYYY dan audit download log aktif'),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Sinkronisasi Waktu WIB', true),
          makeCell('Chrony NTP server internal + TZ=Asia/Jakarta pada seluruh node'),
          makeCell('Zero hardcoded dates; lib/worldTime.ts mengunci seluruh timestamp ke WIB'),
        ],
      }),
    ],
  });

  const doc = new Document({
    creator: 'PT Sepuluh Sumber Anugerah ERP Automation',
    title: 'PT SSA EPC Operations Portal — Executive Showcase & Panduan Alur Bisnis',
    sections: [
      {
        properties: {
          page: {
            margin: { top: 820, right: 820, bottom: 820, left: 820 },
          },
        },
        children: [
          ...coverChildren,
          metaTable,
          ...rbacIntro,
          rbacTable,
          ...flowSections,
          ...featureSections,
          ...proxmoxIntro,
          proxmoxTable,
        ],
      },
    ],
  });

  fs.mkdirSync(path.dirname(OUT_DOCX), { recursive: true });
  const buffer = await Packer.toBuffer(doc);
  fs.writeFileSync(OUT_DOCX, buffer);
  console.log(`Generated ${OUT_DOCX} (${(buffer.byteLength / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error('Failed to build showcase docx:', err);
  process.exit(1);
});
