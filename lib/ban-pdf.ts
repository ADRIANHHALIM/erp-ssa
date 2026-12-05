import { createHash } from 'node:crypto';
import { formatWibTimestamp } from '@/lib/worldTime';

function escapePdfText(text: string): string { return text.normalize('NFKD').replace(/[^\x20-\x7E]/g, '?').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'); }
function money(value: number): string { return `Rp ${Math.round(value).toLocaleString('id-ID')}`; }

export interface BanPdfInput { inquiryCode: string; projectCode: string; supplierName: string; rounds: Array<{ number: number; label: string; total: number }>; initialTotal: number; finalTotal: number; paymentTerms: string; leadTimeDays: number | null; generatedAt?: Date }

export function buildBanPdfBuffer(input: BanPdfInput): { buffer: Buffer; digest: string } {
  const avoidance = input.initialTotal - input.finalTotal;
  const percent = input.initialTotal > 0 ? (avoidance / input.initialTotal) * 100 : 0;
  const generatedAt = input.generatedAt ?? new Date();
  const digest = createHash('sha256').update(JSON.stringify({ ...input, generatedAt: generatedAt.toISOString() })).digest('hex');
  const lines = [
    { y: 790, size: 15, text: 'PT SEPULUH SUMBER ANUGERAH (PT SSA)', bold: true },
    { y: 770, size: 13, text: 'BERITA ACARA KLARIFIKASI & NEGOSIASI (BAN)', bold: true },
    { y: 746, size: 9, text: `Inquiry: ${input.inquiryCode}    Project: ${input.projectCode}` },
    { y: 728, size: 9, text: `Supplier: ${input.supplierName}` },
    { y: 700, size: 11, text: 'Round-by-round commercial summary', bold: true },
    ...input.rounds.slice(0, 12).map((round, index) => ({ y: 680 - index * 17, size: 9, text: `${round.label}: ${money(round.total)}` })),
    { y: 450, size: 10, text: `Initial offer total: ${money(input.initialTotal)}` },
    { y: 432, size: 10, text: `Final BAFO total: ${money(input.finalTotal)}`, bold: true },
    { y: 414, size: 10, text: `Cost avoidance: ${money(avoidance)} (${percent.toFixed(2)}%)` },
    { y: 382, size: 9, text: `Agreed payment terms: ${input.paymentTerms || 'To be confirmed'}` },
    { y: 364, size: 9, text: `Lead time: ${input.leadTimeDays === null ? 'To be confirmed' : `${input.leadTimeDays} days`}` },
    { y: 330, size: 8, text: `Generated ${formatWibTimestamp(generatedAt)} WIB` },
    { y: 300, size: 7, text: `SHA-256 verification digest: ${digest}` },
  ];
  const ops = lines.map((line) => `BT /${line.bold ? 'F2' : 'F1'} ${line.size} Tf 54 ${line.y} Td (${escapePdfText(line.text)}) Tj ET`).join('\n');
  const objects = ['1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n', '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n', `4 0 obj\n<< /Length ${Buffer.byteLength(ops, 'utf8')} >>\nstream\n${ops}\nendstream\nendobj\n`, '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n', '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>\nendobj\n'];
  let pdf = '%PDF-1.4\n'; const offsets = [0];
  for (const object of objects) { offsets.push(Buffer.byteLength(pdf, 'utf8')); pdf += object; }
  const xref = Buffer.byteLength(pdf, 'utf8'); pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('') + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return { buffer: Buffer.from(pdf, 'utf8'), digest };
}
