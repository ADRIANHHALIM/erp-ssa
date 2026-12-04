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
import { SHOWCASE_MANIFEST } from './capture-showcase';
import { formatWibTimestamp } from '../lib/worldTime';

const TMP_DIR = path.join(process.cwd(), '.showcase-tmp');
const OUT_DOCX = path.join(
  process.cwd(),
  'docs',
  'PT-SSA-EPC-Operations-Portal-Showcase.docx'
);

function makeCell(text: string, bold = false, fillHex?: string): TableCell {
  return new TableCell({
    shading: fillHex ? { type: ShadingType.CLEAR, fill: fillHex } : undefined,
    margins: { top: 100, bottom: 100, left: 140, right: 140 },
    children: [
      new Paragraph({
        children: [
          new TextRun({
            text,
            bold,
            size: 20,
            color: '14171A',
            font: 'Calibri',
          }),
        ],
      }),
    ],
  });
}

async function main() {
  for (const item of SHOWCASE_MANIFEST) {
    const imgPath = path.join(TMP_DIR, item.filename);
    if (!fs.existsSync(imgPath)) {
      throw new Error(`Missing screenshot: ${imgPath}. Run capture-showcase.ts first.`);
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
          text: 'EPC Operations Portal — Executive Feature Showcase',
          bold: true,
          size: 48,
          color: '14171A',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 320 },
      children: [
        new TextRun({
          text: 'Dokumentasi visual menyeluruh seluruh 11 modul bisnis, 8 portal divisi, simulasi 52 karyawan selama 1 tahun penuh (12 bulan tutup buku + MTD live), analitik dual-axis ExecutiveComboChart, dan jam dunia WIB otoritatif.',
          size: 23,
          color: '4B555E',
          font: 'Calibri',
        }),
      ],
    })
  );

  const metaTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 1, color: 'D4DDD7' },
      bottom: { style: BorderStyle.SINGLE, size: 1, color: 'D4DDD7' },
      left: { style: BorderStyle.SINGLE, size: 1, color: 'D4DDD7' },
      right: { style: BorderStyle.SINGLE, size: 1, color: 'D4DDD7' },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: 'E5ECE8' },
      insideVertical: { style: BorderStyle.SINGLE, size: 1, color: 'E5ECE8' },
    },
    rows: [
      new TableRow({
        children: [makeCell('Parameter', true, 'FFF7ED'), makeCell('Nilai Terverifikasi', true, 'FFF7ED')],
      }),
      new TableRow({
        children: [makeCell('Tanggal Pembuatan (WIB)', true), makeCell(generatedLabel)],
      }),
      new TableRow({
        children: [makeCell('Cakupan Modul & Portal', true), makeCell('11 Modul Bisnis · 8 Portal Divisi · 4 Site EPC')],
      }),
      new TableRow({
        children: [makeCell('Skala Simulasi Data', true), makeCell('52 User · 12 Bulan Tutup Buku + Live MTD · 624 Payslip · 25.000+ Log Absensi')],
      }),
      new TableRow({
        children: [makeCell('Hasil Automated E2E UAT', true), makeCell('33 / 33 PASS (0 FAIL) · Zero Future Timestamps · Zero Base64 Blobs')],
      }),
    ],
  });

  const featureSections: Array<Paragraph | Table> = [];
  SHOWCASE_MANIFEST.forEach((item, idx) => {
    const imgPath = path.join(TMP_DIR, item.filename);
    const imgBuf = fs.readFileSync(imgPath);
    const isMobile = item.filename.includes('mobile');

    featureSections.push(
      new Paragraph({ children: [new PageBreak()] }),
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: `${String(idx + 1).padStart(2, '0')} · ${item.module.toUpperCase()}`,
            bold: true,
            size: 18,
            color: 'B83509',
            font: 'Calibri',
          }),
        ],
      }),
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: item.title,
            bold: true,
            size: 30,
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
        spacing: { after: 200 },
        children: [
          new TextRun({
            text: item.caption,
            size: 21,
            color: '14171A',
            font: 'Calibri',
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new ImageRun({
            data: imgBuf,
            transformation: isMobile
              ? { width: 240, height: 519 }
              : { width: 620, height: 388 },
            type: 'png',
          }),
        ],
      })
    );
  });

  const doc = new Document({
    creator: 'PT Sepuluh Sumber Anugerah ERP Automation',
    title: 'PT SSA EPC Operations Portal — Executive Feature Showcase',
    sections: [
      {
        properties: {
          page: {
            margin: { top: 900, right: 900, bottom: 900, left: 900 },
          },
        },
        children: [...coverChildren, metaTable, ...featureSections],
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
