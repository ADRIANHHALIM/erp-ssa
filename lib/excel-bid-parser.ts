import * as XLSX from 'xlsx';
export type BidColumn = 'itemCode' | 'description' | 'qty' | 'unit' | 'unitPrice' | 'brandSpec' | 'notes';
export type BidRow = { rowIndex: number; itemCode: string; description: string; qty: number | null; unit: string; unitPrice: number | null; brandSpec: string; notes: string; isNoQuote: boolean; formulaErrorFlag: boolean };
export type ColumnMapping = Partial<Record<BidColumn, string | number>>;
const ERROR_RE = /^#(?:REF!|DIV\/0!|VALUE!|NAME\?|N\/A)$/i;
const ALIASES: Record<BidColumn, string[]> = { itemCode: ['itemcode', 'code', 'kode', 'no', 'item no', 'material code'], description: ['description', 'uraian', 'item', 'deskripsi', 'scope'], qty: ['qty', 'quantity', 'volume', 'jumlah', 'kuantitas'], unit: ['unit', 'uom', 'satuan', 'sat'], unitPrice: ['unitprice', 'price', 'unit rate', 'harga satuan', 'harga'], brandSpec: ['brandspec', 'brand', 'specification', 'spesifikasi', 'merk'], notes: ['notes', 'remarks', 'remark', 'catatan', 'keterangan'] };
function normalize(value: unknown): string { return String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ''); }
export function parseBidNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  let text = String(value ?? '').trim().replace(/[\sRp$€£]/gi, '');
  if (!text || /^(n\/?q|-)$/i.test(text) || ERROR_RE.test(text)) return null;
  if (/^\d{1,3}(?:\.\d{3})+$/.test(text)) text = text.replace(/\./g, '');
  if (/^\d{1,3}(?:,\d{3})+$/.test(text)) text = text.replace(/,/g, '');
  const comma = text.lastIndexOf(','), dot = text.lastIndexOf('.');
  if (comma > dot) text = text.replace(/\./g, '').replace(',', '.');
  else if (dot > comma) text = text.replace(/,/g, '');
  else if (comma >= 0) text = text.replace(',', '.');
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}
function cellText(cell: XLSX.CellObject | undefined): unknown { if (!cell) return ''; if (typeof cell.v === 'string' && ERROR_RE.test(cell.v.trim())) return cell.v.trim(); return cell.w ?? cell.v ?? ''; }
export function parseVendorBid(buffer: Buffer, mapping?: ColumnMapping) {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellFormula: true, cellNF: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) throw new Error('Workbook has no worksheets.');
  const range = XLSX.utils.decode_range(sheet['!ref'] ?? 'A1:A1');
  const matrix: unknown[][] = [];
  for (let r = range.s.r; r <= range.e.r; r++) { const line: unknown[] = []; for (let c = range.s.c; c <= range.e.c; c++) line.push(cellText(sheet[XLSX.utils.encode_cell({ r, c })])); matrix.push(line); }
  const headerRowIndex = matrix.findIndex((row) => row.filter((value) => String(value ?? '').trim()).length >= 2 && row.some((value) => Object.values(ALIASES).flat().some((alias) => normalize(value).includes(normalize(alias)))));
  const headerRow = matrix[headerRowIndex >= 0 ? headerRowIndex : 0] ?? [];
  const headers = headerRow.map((value, index) => String(value ?? '').trim() || 'Column ' + (index + 1));
  const suggestedMapping: ColumnMapping = { ...(mapping ?? {}) };
  for (const field of Object.keys(ALIASES) as BidColumn[]) { if (suggestedMapping[field] !== undefined) continue; const match = headers.findIndex((header) => ALIASES[field].some((alias) => normalize(header).includes(normalize(alias)))); if (match >= 0) suggestedMapping[field] = match; }
  const rows: BidRow[] = [], warnings: string[] = [];
  for (let i = Math.max(headerRowIndex + 1, 1); i < matrix.length; i++) {
    const line = matrix[i]; if (!line.some((value) => String(value ?? '').trim())) continue;
    const valueFor = (field: BidColumn) => { const col = suggestedMapping[field]; return typeof col === 'number' ? line[col] : typeof col === 'string' ? line[headers.indexOf(col)] : ''; };
    const rawPrice = valueFor('unitPrice'), formulaErrorFlag = line.some((value) => typeof value === 'string' && ERROR_RE.test(value.trim()));
    if (formulaErrorFlag) warnings.push('Row ' + (i + 1) + ': formula error detected.');
    const unitPrice = parseBidNumber(rawPrice);
    rows.push({ rowIndex: i + 1, itemCode: String(valueFor('itemCode') ?? '').trim(), description: String(valueFor('description') ?? '').trim(), qty: parseBidNumber(valueFor('qty')), unit: String(valueFor('unit') ?? '').trim(), unitPrice, brandSpec: String(valueFor('brandSpec') ?? '').trim(), notes: String(valueFor('notes') ?? '').trim(), isNoQuote: unitPrice === null || unitPrice === 0, formulaErrorFlag });
  }
  return { sheetName: workbook.SheetNames[0], headers, headerRowIndex: Math.max(headerRowIndex, 0), mergedCellRanges: (sheet['!merges'] ?? []).length, suggestedMapping, rows, warnings };
}
