import { formatWibDate, getWibParts } from './worldTime';

export type HrDocumentType =
  | 'ANNUAL'
  | 'SICK'
  | 'PERMIT_TO_WORK'
  | 'SITE_ASSIGNMENT'
  | 'HSE_CLEARANCE';

export interface HrDocumentPdfInput {
  id: string;
  documentNumber: string;
  leaveType: HrDocumentType;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  employeeName: string;
  employeeNik: string;
  division: string;
  jobTitle: string;
  projectCode: string;
  projectName: string;
  siteAddress: string;
  startDate: string;
  endDate: string;
  reason: string;
  aiRecommendation: string | null;
  reviewNotes: string | null;
  approverName: string | null;
  approverRole: string | null;
  reviewedAt: string | null;
  verificationCode: string | null;
}

const DOC_TYPE_TITLES: Record<HrDocumentType, string> = {
  PERMIT_TO_WORK: 'PERMIT TO WORK (PTW) - OFFICIAL AUTHORIZATION',
  SITE_ASSIGNMENT: 'SURAT TUGAS LAPANGAN (SITE ASSIGNMENT ORDER)',
  HSE_CLEARANCE: 'HSE CLEARANCE CERTIFICATE (K3 SITE PASS)',
  ANNUAL: 'SURAT IZIN CUTI TAHUNAN (OFFICIAL LEAVE APPROVAL)',
  SICK: 'SURAT KETERANGAN IZIN SAKIT (MEDICAL LEAVE RECORD)',
};

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return ['-'];
  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if ((current + ' ' + word).trim().length > maxChars) {
      if (current) lines.push(current);
      current = word.slice(0, maxChars);
    } else {
      current = (current + ' ' + word).trim();
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

function formatWibDateTime(iso: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d) + ' WIB'
  );
}

export function formatHrDocumentNumber(
  leaveType: HrDocumentType,
  id: string,
  issuedAt: Date = new Date()
): string {
  const prefixMap: Record<HrDocumentType, string> = {
    PERMIT_TO_WORK: 'PTW',
    SITE_ASSIGNMENT: 'STG',
    HSE_CLEARANCE: 'HSE',
    ANNUAL: 'CUT',
    SICK: 'MED',
  };
  const prefix = prefixMap[leaveType] ?? 'HRD';
  const parts = getWibParts(issuedAt);
  const yyyy = parts.year;
  const mm = String(parts.month).padStart(2, '0');
  const seq = id.replace(/-/g, '').slice(0, 4).toUpperCase();
  return `${prefix}/SSA/${yyyy}/${mm}/${seq}`;
}

export function buildHrDocumentEmailHtml(params: {
  documentNumber: string;
  leaveType: HrDocumentType;
  status: 'APPROVED' | 'REJECTED';
  employeeName: string;
  employeeNik: string;
  projectCode: string;
  projectName: string;
  startDate: string;
  endDate: string;
  reviewNotes: string | null;
  verificationCode: string | null;
}): { subject: string; htmlBody: string; textBody: string } {
  const title = DOC_TYPE_TITLES[params.leaveType] ?? 'Dokumen HRD PT SSA';
  const statusLabel = params.status === 'APPROVED' ? 'DISETUJUI (APPROVED)' : 'DITOLAK (REJECTED)';
  const subject = `[PT SSA HRD] ${params.documentNumber} - ${title} (${params.status})`;
  const htmlBody = `
    <div style="font-family:Arial,sans-serif;color:#14171A;max-width:620px;margin:0 auto;border:1px solid #FF9A00;border-radius:12px;overflow:hidden;">
      <div style="background:#FF9A00;padding:16px 20px;color:#14171A;">
        <div style="font-size:11px;font-family:monospace;font-weight:bold;letter-spacing:1px;">PT SEPULUH SUMBER ANUGERAH · HRD &amp; EPC COMMAND</div>
        <h2 style="margin:6px 0 0;font-size:18px;">${title}</h2>
      </div>
      <div style="padding:20px;background:#FFFFFF;">
        <p style="margin-top:0;">Yth. <strong>${params.employeeName}</strong> (${params.employeeNik}),</p>
        <p>Pengajuan dokumen Anda untuk proyek <strong>${params.projectCode} (${params.projectName})</strong> telah diproses dengan status: <strong>${statusLabel}</strong>.</p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin:14px 0;">
          <tr><td style="padding:6px 0;color:#4B555E;">Nomor Dokumen</td><td style="padding:6px 0;font-family:monospace;font-weight:bold;">${params.documentNumber}</td></tr>
          <tr><td style="padding:6px 0;color:#4B555E;">Periode Berlaku</td><td style="padding:6px 0;font-family:monospace;">${formatWibDate(params.startDate)} s/d ${formatWibDate(params.endDate)}</td></tr>
          ${params.verificationCode ? `<tr><td style="padding:6px 0;color:#4B555E;">Kode Verifikasi</td><td style="padding:6px 0;font-family:monospace;">${params.verificationCode}</td></tr>` : ''}
          ${params.reviewNotes ? `<tr><td style="padding:6px 0;color:#4B555E;">Catatan Approver</td><td style="padding:6px 0;">${params.reviewNotes}</td></tr>` : ''}
        </table>
        <p style="font-size:12px;color:#4B555E;margin-bottom:0;">
          ${params.status === 'APPROVED' ? 'Dokumen PDF resmi terlampir pada email ini dan dapat diunduh ulang melalui menu Employees & HSE.' : 'Silakan perbaiki pengajuan sesuai catatan approver di atas.'}
        </p>
      </div>
    </div>
  `.trim();

  const textBody = `${title}\nNo: ${params.documentNumber}\nStatus: ${statusLabel}\nKaryawan: ${params.employeeName} (${params.employeeNik})\nProyek: ${params.projectCode} - ${params.projectName}\nPeriode: ${params.startDate.slice(0, 10)} s/d ${params.endDate.slice(0, 10)}\n${params.reviewNotes ? `Catatan: ${params.reviewNotes}\n` : ''}`;

  return { subject, htmlBody, textBody };
}

export function buildHrDocumentPdf(input: HrDocumentPdfInput): Buffer {
  const docTitle = DOC_TYPE_TITLES[input.leaveType] ?? 'OFFICIAL HRD DOCUMENT';
  const lines: Array<{ y: number; size: number; text: string; bold?: boolean }> = [];
  let y = 775;

  const push = (text: string, size = 10, bold = false, step = 16) => {
    if (y < 60) return;
    lines.push({ y, size, text, bold });
    y -= step;
  };

  push('PT SEPULUH SUMBER ANUGERAH - EPC OPERATIONS (GRADE 7)', 13, true, 18);
  push(docTitle, 11, true, 16);
  push('==========================================================================', 9, false, 16);

  push(`Document No     : ${input.documentNumber}`, 10, true, 16);
  push(`Document Status : ${input.status}`, 10, true, 16);
  push(`Issue Date      : ${formatWibDateTime(input.reviewedAt || new Date().toISOString())}`, 10, false, 16);
  push(`Project / Site  : ${input.projectCode} - ${input.projectName}`, 10, false, 15);
  for (const addrLine of wrapText(`Site Address    : ${input.siteAddress}`, 72)) {
    push(addrLine, 9, false, 14);
  }

  y -= 6;
  push('--------------------------------------------------------------------------', 9, false, 15);
  push('PERSONNEL & ASSIGNMENT DETAILS', 10, true, 16);
  push(`Employee Name   : ${input.employeeName}`, 10, false, 16);
  push(`Employee NIK    : ${input.employeeNik}`, 10, false, 16);
  push(`Division / Role : ${input.division} / ${input.jobTitle}`, 10, false, 16);
  push(`Effective Dates : ${input.startDate.slice(0, 10)} s/d ${input.endDate.slice(0, 10)}`, 10, true, 16);

  y -= 4;
  push('Scope / Reason  :', 10, true, 15);
  for (const rLine of wrapText(input.reason, 72)) {
    push(`  ${rLine}`, 9, false, 14);
  }

  if (input.aiRecommendation) {
    y -= 4;
    push('AI Advisory Note:', 9, true, 14);
    for (const aLine of wrapText(input.aiRecommendation, 74)) {
      push(`  ${aLine}`, 9, false, 13);
    }
  }

  if (input.reviewNotes) {
    y -= 4;
    push('Approver Notes  :', 9, true, 14);
    for (const nLine of wrapText(input.reviewNotes, 74)) {
      push(`  ${nLine}`, 9, false, 13);
    }
  }

  y -= 10;
  push('--------------------------------------------------------------------------', 9, false, 16);
  push('OFFICIAL DIGITAL APPROVAL SEAL', 10, true, 16);
  push(`Approved By     : ${input.approverName ?? 'Pending Review'} (${input.approverRole ?? '-'})`, 10, false, 16);
  push(`Approval Time   : ${formatWibDateTime(input.reviewedAt)}`, 10, false, 16);
  push(`Verification ID : ${input.verificationCode ?? 'PENDING'}`, 10, true, 18);
  push('Electronically issued by PT SSA HRD & EPC Command Center.', 8, false, 12);

  const streamOps = lines
    .map(
      (l) =>
        `BT /${l.bold ? 'F2' : 'F1'} ${l.size} Tf 50 ${l.y} Td (${escapePdfText(l.text)}) Tj ET`
    )
    .join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamOps, 'utf8')} >>\nstream\n${streamOps}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>\nendobj\n',
  ];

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
