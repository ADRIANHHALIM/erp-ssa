export interface PayslipPdfInput {
  period: string;
  nik: string;
  fullName: string;
  division: string;
  jobTitle: string;
  bankAccount: string | null;
  grossSalary: number;
  bpjsKesehatan: number;
  bpjsTk: number;
  pph21Est: number;
  deductions: number;
  netSalary: number;
}

function escapePdfText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function fmtIdr(val: number): string {
  return `Rp ${Math.round(val).toLocaleString('id-ID')}`;
}

/**
 * Generates a valid, dependency-free single-page PDF 1.4 payslip buffer.
 */
export function buildPayslipPdfBuffer(data: PayslipPdfInput): Buffer {
  const lines: Array<{ y: number; size: number; text: string; bold?: boolean }> = [
    { y: 760, size: 15, text: 'PT SEPULUH SUMBER ANUGERAH (PT SSA)', bold: true },
    { y: 742, size: 10, text: 'EPC General Contractor - Official Electronic Payslip' },
    { y: 724, size: 9, text: '--------------------------------------------------------------------------' },
    { y: 704, size: 11, text: `Pay Period      : ${data.period}`, bold: true },
    { y: 686, size: 10, text: `Employee NIK    : ${data.nik}` },
    { y: 670, size: 10, text: `Employee Name   : ${data.fullName}` },
    { y: 654, size: 10, text: `Division / Role : ${data.division} - ${data.jobTitle}` },
    { y: 638, size: 10, text: `Bank Account    : ${data.bankAccount || 'N/A'}` },
    { y: 616, size: 9, text: '--------------------------------------------------------------------------' },
    { y: 596, size: 11, text: 'EARNINGS & STATUTORY DEDUCTIONS', bold: true },
    { y: 574, size: 10, text: `Gross Base Salary                  : ${fmtIdr(data.grossSalary)}` },
    { y: 556, size: 10, text: `BPJS Kesehatan (1%)                : -${fmtIdr(data.bpjsKesehatan)}` },
    { y: 538, size: 10, text: `BPJS Ketenagakerjaan (3% JHT+JP)   : -${fmtIdr(data.bpjsTk)}` },
    { y: 520, size: 10, text: `Estimated PPh 21                   : -${fmtIdr(data.pph21Est)}` },
    { y: 500, size: 10, text: `Total Deductions                   : -${fmtIdr(data.deductions)}` },
    { y: 480, size: 9, text: '--------------------------------------------------------------------------' },
    { y: 458, size: 13, text: `NET TAKE-HOME PAY                  : ${fmtIdr(data.netSalary)}`, bold: true },
    { y: 420, size: 8, text: 'Confidential document. Protected by PT SSA Payroll Command Center.' },
  ];

  const streamOps = lines
    .map(
      (l) =>
        `BT /${l.bold ? 'F2' : 'F1'} ${l.size} Tf 54 ${l.y} Td (${escapePdfText(l.text)}) Tj ET`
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
