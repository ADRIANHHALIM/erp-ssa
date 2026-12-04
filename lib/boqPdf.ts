import type { BoqDivision, DivisionSubmissionStatus } from '@prisma/client';
import { BOQ_DIVISION_MAP, BOQ_DIVISIONS } from './businessModules';
import { formatWibTimestampWithSeconds } from './worldTime';

export interface BoqPdfItemInput {
  lineNo: number;
  itemName: string;
  unit: string;
  quantity: number;
  materialUnitRate: number;
  laborUnitRate: number;
  totalCost: number;
  isManuallyEdited: boolean;
  overrideReason: string | null;
}

export interface BoqPdfSectionInput {
  division: BoqDivision;
  assignedRole: string;
  status: DivisionSubmissionStatus;
  subtotalMaterial: number;
  subtotalLabor: number;
  sectionTotal: number;
  submittedByName: string | null;
  approvedByName: string | null;
  reviewNotes: string | null;
  items: BoqPdfItemInput[];
}

export interface BoqPdfDocumentInput {
  boqId: string;
  version: number;
  title: string;
  status: string;
  projectCode: string;
  projectName: string;
  clientName: string;
  siteAddress: string;
  regionCode: string;
  regionName: string;
  materialIndex: number;
  laborIndex: number;
  mobilizationCostPerTon: number;
  priceSourceRef: string;
  subtotalDirect: number;
  mobilizationTotal: number;
  grandTotal: number;
  ohpPercent?: number;
  ohpAmount?: number;
  contingencyPercent?: number;
  contingencyAmount?: number;
  ppnPercent?: number;
  ppnAmount?: number;
  equipmentTotal?: number;
  grandTotalWithTax?: number;
  totalWeightTon: number;
  generatedBy: string;
  isDraftPreview: boolean;
  sections: BoqPdfSectionInput[];
}

function cleanAscii(text: string): string {
  return text
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E]/g, ' ');
}

function escPdf(text: string): string {
  return cleanAscii(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function fmtNum(val: number): string {
  return Math.round(val).toLocaleString('en-US').replace(/,/g, '.');
}

function fmtQty(val: number): string {
  if (Number.isInteger(val)) return val.toLocaleString('en-US').replace(/,/g, '.');
  return val.toFixed(2).replace('.', ',');
}

function fitText(text: string, maxLen: number): string {
  const cleaned = cleanAscii(text).trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(0, maxLen - 3))}...`;
}

function textOp(x: number, y: number, size: number, text: string, bold = false): string {
  return `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${y} Td (${escPdf(text)}) Tj ET`;
}

function hLineOp(y: number, width = 0.6, x1 = 36, x2 = 806): string {
  return `q ${width} w 0.65 0.67 0.70 RG ${x1} ${y} m ${x2} ${y} l S Q`;
}

function darkBandOp(x: number, y: number, w: number, h: number): string {
  return `q 0.118 0.141 0.169 rg ${x} ${y} ${w} ${h} re f Q`;
}

/**
 * Compiles an array of page drawing streams into a multi-page PDF 1.4 buffer.
 */
function compilePdfFromStreams(pageStreams: string[], pageW = 842, pageH = 595): Buffer {
  const pageCount = pageStreams.length;
  const fontRegularObjNum = 3 + pageCount * 2;
  const fontBoldObjNum = fontRegularObjNum + 1;

  const objects: string[] = [];
  const kidsRefs: string[] = [];

  for (let i = 0; i < pageCount; i++) {
    const pageObjNum = 3 + i * 2;
    kidsRefs.push(`${pageObjNum} 0 R`);
  }

  objects.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${kidsRefs.join(' ')}] /Count ${pageCount} >>\nendobj\n`);

  for (let i = 0; i < pageCount; i++) {
    const pageObjNum = 3 + i * 2;
    const streamObjNum = pageObjNum + 1;
    const stream = pageStreams[i];

    objects.push(
      `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Contents ${streamObjNum} 0 R /Resources << /Font << /F1 ${fontRegularObjNum} 0 R /F2 ${fontBoldObjNum} 0 R >> >> >>\nendobj\n`
    );
    objects.push(
      `${streamObjNum} 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  }

  objects.push(
    `${fontRegularObjNum} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n`
  );
  objects.push(
    `${fontBoldObjNum} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>\nendobj\n`
  );

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

function buildCoverPageStream(doc: BoqPdfDocumentInput): string {
  const ops: string[] = [];

  // Charcoal top header banner
  ops.push(darkBandOp(36, 515, 770, 52));
  ops.push('q 1 1 1 rg');
  ops.push(textOp(48, 545, 13, 'PT SEPULUH SUMBER ANUGERAH (PT SSA) - MASTER BILL OF QUANTITY', true));
  ops.push(
    textOp(
      48,
      527,
      9,
      doc.isDraftPreview
        ? 'DRAFT PREVIEW - PRELIMINARY INTERNAL CHECK (NOT ALL DIVISIONS APPROVED)'
        : 'FINAL APPROVED MASTER BOQ PACKAGE - REKAPITULASI & DETAIL PEKERJAAN'
    )
  );
  ops.push('Q');

  // Project & Regional Metadata
  ops.push(textOp(36, 492, 10, `Judul Paket : ${fitText(doc.title, 85)}`, true));
  ops.push(textOp(36, 476, 9, `Proyek      : ${doc.projectCode} - ${fitText(doc.projectName, 60)} | Klien: ${fitText(doc.clientName, 32)}`));
  ops.push(textOp(36, 461, 9, `Lokasi Site : ${fitText(doc.siteAddress, 98)}`));
  ops.push(
    textOp(
      36,
      446,
      9,
      `Region      : ${doc.regionCode} (Material ${doc.materialIndex.toFixed(2)}x | Upah ${doc.laborIndex.toFixed(2)}x | Mobilisasi Rp ${fmtNum(doc.mobilizationCostPerTon)}/Ton)`
    )
  );
  ops.push(textOp(36, 431, 8.5, `Ref Harga   : ${fitText(doc.priceSourceRef, 98)}`));
  ops.push(hLineOp(418, 1.0));

  // Rekapitulasi Per Divisi header
  ops.push(textOp(36, 398, 10.5, 'REKAPITULASI RENCANA ANGGARAN BIAYA (RAB) PER DIVISI', true));
  ops.push(hLineOp(390, 0.8));

  // Columns: Divisi | Role PIC | Status | Subtotal Material | Subtotal Upah | Jumlah Divisi (Rp)
  ops.push(textOp(40, 374, 8.5, 'DIVISI', true));
  ops.push(textOp(250, 374, 8.5, 'PIC ROLE', true));
  ops.push(textOp(345, 374, 8.5, 'STATUS', true));
  ops.push(textOp(450, 374, 8.5, 'MATERIAL (Rp)'.padStart(15), true));
  ops.push(textOp(558, 374, 8.5, 'UPAH (Rp)'.padStart(15), true));
  ops.push(textOp(672, 374, 8.5, 'JUMLAH HARGA (Rp)'.padStart(19), true));
  ops.push(hLineOp(366, 0.8));

  let y = 348;
  const totalMatAll = doc.sections.reduce((acc, s) => acc + s.subtotalMaterial, 0);
  const totalLabAll = doc.sections.reduce((acc, s) => acc + s.subtotalLabor, 0);

  for (const meta of BOQ_DIVISIONS) {
    const sec = doc.sections.find((s) => s.division === meta.division);
    const status = sec?.status ?? 'NOT_STARTED';
    const subMat = sec?.subtotalMaterial ?? 0;
    const subLab = sec?.subtotalLabor ?? 0;
    const subTot = sec?.sectionTotal ?? 0;

    ops.push(textOp(40, y, 8.5, fitText(`${meta.code} ${meta.label}`, 38)));
    ops.push(textOp(250, y, 8.5, meta.assignedRole));
    ops.push(textOp(345, y, 8.5, status));
    ops.push(textOp(450, y, 8.5, fmtNum(subMat).padStart(15)));
    ops.push(textOp(558, y, 8.5, fmtNum(subLab).padStart(15)));
    ops.push(textOp(672, y, 8.5, fmtNum(subTot).padStart(19), true));
    ops.push(hLineOp(y - 7, 0.4));
    y -= 24;
  }

  // Summary financial block
  y -= 8;
  ops.push(textOp(40, y, 9, 'SUBTOTAL PEKERJAAN KONSTRUKSI (DIRECT COST)', true));
  ops.push(textOp(450, y, 9, fmtNum(totalMatAll).padStart(15), true));
  ops.push(textOp(558, y, 9, fmtNum(totalLabAll).padStart(15), true));
  ops.push(textOp(672, y, 9, fmtNum(doc.subtotalDirect).padStart(19), true));
  y -= 20;

  ops.push(
    textOp(
      40,
      y,
      9,
      `BIAYA MOBILISASI WORKSHOP CIKANDE (${doc.totalWeightTon.toFixed(2)} Ton x Rp ${fmtNum(doc.mobilizationCostPerTon)}/Ton)`
    )
  );
  ops.push(textOp(672, y, 9, fmtNum(doc.mobilizationTotal).padStart(19)));
  y -= 10;
  ops.push(hLineOp(y, 1.0));
  y -= 18;

  ops.push(textOp(40, y, 10, 'SUBTOTAL RAB SEBELUM OHP & PAJAK', true));
  ops.push(textOp(658, y, 10, `Rp ${fmtNum(doc.grandTotal)}`.padStart(22), true));
  y -= 15;

  if (doc.equipmentTotal !== undefined && doc.equipmentTotal > 0) {
    ops.push(textOp(40, y, 8.5, `   (Termasuk Komponen Sewa Alat / Equipment: Rp ${fmtNum(doc.equipmentTotal)})`));
    y -= 14;
  }

  if (doc.ohpAmount !== undefined && doc.contingencyAmount !== undefined && doc.ppnAmount !== undefined) {
    ops.push(textOp(40, y, 9, `Overhead & Profit (OHP ${doc.ohpPercent ?? 10}%)`));
    ops.push(textOp(672, y, 9, fmtNum(doc.ohpAmount).padStart(19)));
    y -= 14;
    ops.push(textOp(40, y, 9, `Contingency (${doc.contingencyPercent ?? 5}%)`));
    ops.push(textOp(672, y, 9, fmtNum(doc.contingencyAmount).padStart(19)));
    y -= 14;
    ops.push(textOp(40, y, 9, `PPN (${doc.ppnPercent ?? 11}%)`));
    ops.push(textOp(672, y, 9, fmtNum(doc.ppnAmount).padStart(19)));
    y -= 10;
    ops.push(hLineOp(y, 1.0));
    y -= 16;
    ops.push(textOp(40, y, 11, `GRAND TOTAL MASTER BoQ (INC. PPN ${doc.ppnPercent ?? 11}%)`, true));
    ops.push(textOp(658, y, 11, `Rp ${fmtNum(doc.grandTotalWithTax ?? doc.grandTotal)}`.padStart(22), true));
    y -= 12;
  } else {
    y -= 2;
  }
  ops.push(hLineOp(y, 1.2));

  // Sign-off Block
  y -= 26;
  ops.push(textOp(40, y, 9, 'DISUSUN / DIKOORDINASIKAN OLEH:', true));
  ops.push(textOp(310, y, 9, 'DIVERIFIKASI ESTIMATOR & HR ADMIN:', true));
  ops.push(textOp(580, y, 9, 'DISETUJUI PROJECT DIRECTOR:', true));

  y -= 48;
  ops.push(textOp(40, y, 8.5, '______________________________'));
  ops.push(textOp(310, y, 8.5, '______________________________'));
  ops.push(textOp(580, y, 8.5, '______________________________'));

  y -= 14;
  ops.push(textOp(40, y, 8, 'Division Engineering Leads'));
  ops.push(textOp(310, y, 8, 'Cost Control & Central Admin'));
  ops.push(textOp(580, y, 8, 'Director / Final Approver'));

  ops.push(
    textOp(
      36,
      28,
      7.5,
      `Generated by ${fitText(doc.generatedBy, 32)} on ${formatWibTimestampWithSeconds(new Date())} | PT SSA Integrated EPC Portal`
    )
  );

  return ops.join('\n');
}

function buildSectionPageStreams(doc: BoqPdfDocumentInput, section: BoqPdfSectionInput): string[] {
  const meta = BOQ_DIVISION_MAP[section.division];
  const rowsPerPage = 16;
  const totalPagesForSec = Math.max(1, Math.ceil(section.items.length / rowsPerPage));
  const streams: string[] = [];

  for (let p = 0; p < totalPagesForSec; p++) {
    const ops: string[] = [];
    const chunk = section.items.slice(p * rowsPerPage, (p + 1) * rowsPerPage);

    ops.push(darkBandOp(36, 532, 770, 36));
    ops.push('q 1 1 1 rg');
    ops.push(
      textOp(
        48,
        553,
        11,
        `${meta.code}: ${meta.label.toUpperCase()} - ${doc.projectCode}`,
        true
      )
    );
    ops.push(
      textOp(
        48,
        539,
        8.5,
        `Status: ${section.status} | PIC Role: ${section.assignedRole} | Hal ${p + 1}/${totalPagesForSec}`
      )
    );
    ops.push('Q');

    ops.push(
      textOp(
        36,
        514,
        8.5,
        `Submitted by: ${section.submittedByName ?? '-'} | Approved by: ${section.approvedByName ?? '-'} | Region: ${doc.regionCode}`
      )
    );

    // Two-row grouped column header: HARGA SATUAN spans MATERIAL and UPAH
    ops.push(hLineOp(502, 0.9));
    ops.push(textOp(456, 488, 8.5, 'HARGA SATUAN (Rp)', true));
    ops.push(hLineOp(481, 0.5, 434, 606));

    ops.push(textOp(40, 469, 8.5, 'NO', true));
    ops.push(textOp(68, 469, 8.5, 'URAIAN PEKERJAAN', true));
    ops.push(textOp(334, 469, 8.5, 'SAT', true));
    ops.push(textOp(372, 469, 8.5, 'VOLUME'.padStart(10), true));
    ops.push(textOp(436, 469, 8.5, 'MATERIAL'.padStart(14), true));
    ops.push(textOp(522, 469, 8.5, 'UPAH'.padStart(14), true));
    ops.push(textOp(610, 469, 8.5, 'JUMLAH HARGA (Rp)'.padStart(18), true));
    ops.push(textOp(716, 469, 8.5, 'CATATAN', true));
    ops.push(hLineOp(460, 0.9));

    let y = 442;
    if (chunk.length === 0) {
      ops.push(textOp(68, y, 9, '(Belum ada item pekerjaan yang diinput untuk divisi ini.)'));
    } else {
      for (const item of chunk) {
        const tag = item.isManuallyEdited ? '[Edited]' : 'Regional';
        ops.push(textOp(40, y, 8.5, String(item.lineNo).padStart(2)));
        ops.push(textOp(68, y, 8.5, fitText(item.itemName, 49)));
        ops.push(textOp(334, y, 8.5, fitText(item.unit, 5)));
        ops.push(textOp(372, y, 8.5, fmtQty(item.quantity).padStart(10)));
        ops.push(textOp(436, y, 8.5, fmtNum(item.materialUnitRate).padStart(14)));
        ops.push(textOp(522, y, 8.5, fmtNum(item.laborUnitRate).padStart(14)));
        ops.push(textOp(610, y, 8.5, fmtNum(item.totalCost).padStart(18), true));
        ops.push(textOp(716, y, 8, fitText(tag, 14)));
        ops.push(hLineOp(y - 6, 0.3));
        y -= 22;
      }
    }

    if (p === totalPagesForSec - 1) {
      ops.push(hLineOp(82, 0.9));
      ops.push(textOp(68, 66, 9.5, `SUBTOTAL ${meta.code} (${meta.shortLabel.toUpperCase()})`, true));
      ops.push(textOp(428, 66, 9, `Mat: ${fmtNum(section.subtotalMaterial)}`.padStart(17)));
      ops.push(textOp(516, 66, 9, `Upah: ${fmtNum(section.subtotalLabor)}`.padStart(17)));
      ops.push(textOp(610, 66, 9.5, fmtNum(section.sectionTotal).padStart(18), true));
      ops.push(hLineOp(56, 1.0));
      if (section.reviewNotes) {
        ops.push(textOp(36, 40, 8, `Review Note: ${fitText(section.reviewNotes, 120)}`));
      }
    }

    ops.push(
      textOp(
        36,
        24,
        7.5,
        `PT SSA Master BoQ v${doc.version} | ${meta.code} ${meta.shortLabel}`
      )
    );
    streams.push(ops.join('\n'));
  }

  return streams;
}

/**
 * Generates individual section PDFs for Stirling-PDF /api/v1/general/merge-pdfs
 * and a single local multi-page fallback PDF in case Stirling-PDF is unreachable.
 */
export function buildMasterBoqPdfBundle(doc: BoqPdfDocumentInput): {
  parts: Array<{ filename: string; buffer: Buffer }>;
  fallbackMergedPdf: Buffer;
} {
  const coverStream = buildCoverPageStream(doc);
  const parts: Array<{ filename: string; buffer: Buffer }> = [
    { filename: '00-cover-rekapitulasi.pdf', buffer: compilePdfFromStreams([coverStream]) },
  ];

  const allStreams: string[] = [coverStream];

  for (let i = 0; i < BOQ_DIVISIONS.length; i++) {
    const meta = BOQ_DIVISIONS[i];
    const sec = doc.sections.find((s) => s.division === meta.division) ?? {
      division: meta.division,
      assignedRole: meta.assignedRole,
      status: 'NOT_STARTED' as DivisionSubmissionStatus,
      subtotalMaterial: 0,
      subtotalLabor: 0,
      sectionTotal: 0,
      submittedByName: null,
      approvedByName: null,
      reviewNotes: null,
      items: [],
    };
    const secStreams = buildSectionPageStreams(doc, sec);
    allStreams.push(...secStreams);
    parts.push({
      filename: `0${i + 1}-${meta.division.toLowerCase()}.pdf`,
      buffer: compilePdfFromStreams(secStreams),
    });
  }

  return {
    parts,
    fallbackMergedPdf: compilePdfFromStreams(allStreams),
  };
}
