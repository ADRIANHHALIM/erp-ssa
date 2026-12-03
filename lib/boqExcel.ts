import * as XLSX from 'xlsx';
import type { BoqDivision } from '@prisma/client';
import { BOQ_DIVISIONS } from './businessModules';

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]+/;

/**
 * Neutralizes spreadsheet formula injection by stripping leading =, +, -, @, tab, or CR.
 */
export function sanitizeExcelCellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  const raw = String(value).trim();
  return raw.replace(FORMULA_PREFIX_RE, '').trim();
}

function parseNumericCell(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  const cleaned = String(value ?? '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/,/g, '');
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export interface ParsedExcelBoqRow {
  rowNumber: number;
  catalogCode: string | null;
  itemName: string;
  unit: string;
  quantity: number;
  materialUnitRate: number | null;
  laborUnitRate: number | null;
  equipmentUnitRate: number | null;
  notes: string | null;
}

export interface ExcelImportRowError {
  rowNumber: number;
  message: string;
}

export function buildBoqTemplateWorkbook(params: {
  divisionLabel: string;
  catalogSamples: Array<{
    code: string;
    name: string;
    unit: string;
    baseMaterialRate: number;
    baseLaborRate: number;
    baseEquipmentRate: number;
  }>;
}): Buffer {
  const wb = XLSX.utils.book_new();

  const headers = [
    'CatalogCode (Opsional)',
    'Uraian Pekerjaan',
    'Satuan',
    'Volume',
    'Material (Rp)',
    'Upah (Rp)',
    'Equipment (Rp)',
    'Catatan',
  ];

  const sampleRows =
    params.catalogSamples.length > 0
      ? params.catalogSamples.slice(0, 5).map((cat) => [
          cat.code,
          cat.name,
          cat.unit,
          10,
          Math.round(cat.baseMaterialRate),
          Math.round(cat.baseLaborRate),
          Math.round(cat.baseEquipmentRate),
          `Contoh item ${params.divisionLabel}`,
        ])
      : [
          ['', 'Pekerjaan Custom Contoh', 'ls', 1, 5000000, 2500000, 1000000, 'Contoh custom item'],
        ];

  const wsTemplate = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
  wsTemplate['!cols'] = [
    { wch: 22 },
    { wch: 44 },
    { wch: 10 },
    { wch: 12 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTemplate, 'BoQ_Import_Template');

  const guideRows = [
    ['PT SEPULUH SUMBER ANUGERAH — PANDUAN IMPORT EXCEL BoQ'],
    ['Divisi Target', params.divisionLabel],
    [''],
    ['Aturan Kolom:'],
    ['1. CatalogCode (Opsional)', 'Jika diisi kode AHSP yang valid, harga regional default dapat diisi otomatis jika kolom Material/Upah/Equipment dikosongkan.'],
    ['2. Uraian Pekerjaan', 'Wajib diisi jika CatalogCode kosong (maks 255 karakter).'],
    ['3. Satuan', 'Wajib diisi jika CatalogCode kosong (contoh: kg, m, m3, unit, jam, ls).'],
    ['4. Volume', 'Wajib angka > 0.'],
    ['5. Material / Upah / Equipment (Rp)', 'Angka >= 0 (Rupiah).'],
    ['6. Keamanan', 'Sel dengan awalan formula (=, +, -, @) otomatis disanitasi oleh server.'],
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 34 }, { wch: 80 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan');

  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

function getField(row: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (key in row && row[key] !== undefined && row[key] !== '') {
      return row[key];
    }
  }
  const normalizedEntries = Object.entries(row).map(([k, v]) => [k.trim().toLowerCase(), v] as const);
  for (const key of keys) {
    const target = key.toLowerCase();
    const hit = normalizedEntries.find(([k]) => k === target || k.startsWith(target));
    if (hit && hit[1] !== undefined && hit[1] !== '') return hit[1];
  }
  return '';
}

export function parseBoqImportWorkbook(buffer: Buffer): {
  validRows: ParsedExcelBoqRow[];
  errors: ExcelImportRowError[];
  totalRows: number;
} {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = wb.SheetNames.includes('BoQ_Import_Template')
    ? 'BoQ_Import_Template'
    : wb.SheetNames[0];

  if (!sheetName) {
    return { validRows: [], errors: [{ rowNumber: 1, message: 'Workbook kosong / tidak memiliki sheet.' }], totalRows: 0 };
  }

  const ws = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

  const validRows: ParsedExcelBoqRow[] = [];
  const errors: ExcelImportRowError[] = [];

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    const catalogCode = sanitizeExcelCellText(
      getField(raw, ['CatalogCode (Opsional)', 'CatalogCode', 'Kode Katalog', 'Code'])
    );
    const itemName = sanitizeExcelCellText(
      getField(raw, ['Uraian Pekerjaan', 'Item Name', 'ItemName', 'Nama Item'])
    );
    const unit = sanitizeExcelCellText(getField(raw, ['Satuan', 'Unit']));
    const qtyRaw = getField(raw, ['Volume', 'Quantity', 'Qty']);
    const matRaw = getField(raw, ['Material (Rp)', 'Material', 'materialUnitRate']);
    const labRaw = getField(raw, ['Upah (Rp)', 'Upah', 'Labor', 'laborUnitRate']);
    const eqRaw = getField(raw, ['Equipment (Rp)', 'Equipment', 'Sewa Alat', 'equipmentUnitRate']);
    const notes = sanitizeExcelCellText(getField(raw, ['Catatan', 'Notes']));

    const isBlankRow = !catalogCode && !itemName && !unit && String(qtyRaw).trim() === '';
    if (isBlankRow) return;

    const quantity = parseNumericCell(qtyRaw);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      errors.push({ rowNumber, message: 'Volume harus angka > 0.' });
      return;
    }

    if (!catalogCode && (!itemName || !unit)) {
      errors.push({
        rowNumber,
        message: 'Uraian Pekerjaan dan Satuan wajib diisi jika CatalogCode kosong.',
      });
      return;
    }

    const matVal = String(matRaw).trim() === '' ? null : parseNumericCell(matRaw);
    const labVal = String(labRaw).trim() === '' ? null : parseNumericCell(labRaw);
    const eqVal = String(eqRaw).trim() === '' ? null : parseNumericCell(eqRaw);

    if (
      (matVal !== null && (!Number.isFinite(matVal) || matVal < 0)) ||
      (labVal !== null && (!Number.isFinite(labVal) || labVal < 0)) ||
      (eqVal !== null && (!Number.isFinite(eqVal) || eqVal < 0))
    ) {
      errors.push({ rowNumber, message: 'Harga Material, Upah, dan Equipment harus angka >= 0.' });
      return;
    }

    validRows.push({
      rowNumber,
      catalogCode: catalogCode || null,
      itemName: itemName.slice(0, 255),
      unit: unit.slice(0, 40),
      quantity,
      materialUnitRate: matVal !== null ? Math.round(matVal) : null,
      laborUnitRate: labVal !== null ? Math.round(labVal) : null,
      equipmentUnitRate: eqVal !== null ? Math.round(eqVal) : null,
      notes: notes ? notes.slice(0, 500) : null,
    });
  });

  return {
    validRows,
    errors,
    totalRows: rawRows.length,
  };
}

const DIVISION_SHEET_NAMES: Record<BoqDivision, string> = {
  CIVIL_STRUCTURAL: 'Div_I_Sipil',
  MECHANICAL_PIPING: 'Div_II_Mekanikal',
  ELEKTRIKAL_INSTRUMEN: 'Div_III_Elektrikal',
  ELECTRICAL_INSTRUMENT: 'Div_III_Elektrikal',
  HSE_PRELIMINARIES: 'Div_IV_HSE',
} as Record<string, string>;

export interface BoqExportInput {
  title: string;
  version: number;
  status: string;
  project: { code: string; name: string; clientName: string };
  region: { code: string; name: string; materialIndex: number; laborIndex: number; mobilizationCostPerTon: number };
  rabSummary: {
    directCostTotal: number;
    indirectCostTotal: number;
    equipmentTotal: number;
    subtotalMaterial: number;
    subtotalLabor: number;
    mobilizationTotal: number;
    subtotalBeforeOverhead: number;
    ohpPercent: number;
    ohpAmount: number;
    contingencyPercent: number;
    contingencyAmount: number;
    dppTotal: number;
    ppnPercent: number;
    ppnAmount: number;
    grandTotalWithTax: number;
  };
  sections: Array<{
    division: BoqDivision;
    status: string;
    sectionTotal: number;
    items: Array<{
      lineNo: number;
      itemName: string;
      unit: string;
      quantity: number;
      materialUnitRate: number;
      laborUnitRate: number;
      equipmentUnitRate: number;
      unitRateApplied: number;
      totalCost: number;
      procuredQuantity: number;
      notes: string | null;
    }>;
  }>;
}

export function buildBoqExportWorkbook(boq: BoqExportInput): Buffer {
  const wb = XLSX.utils.book_new();

  const divisionSummaryRows: Array<Array<string | number | { f: string }>> = [];
  const divisionSheetMeta: Array<{ sheetName: string; lastDataRow: number }> = [];

  for (const meta of BOQ_DIVISIONS) {
    const sec = boq.sections.find((s) => s.division === meta.division);
    const sheetName = DIVISION_SHEET_NAMES[meta.division] ?? meta.division.slice(0, 28);
    const items = sec?.items ?? [];

    const headerRow = [
      'No',
      'Uraian Pekerjaan',
      'Satuan',
      'Volume',
      'Material (Rp)',
      'Upah (Rp)',
      'Equipment (Rp)',
      'Harga Satuan (Rp)',
      'Jumlah Harga (Rp)',
      'Procured Qty',
      'Catatan',
    ];

    const dataRows = items.map((it, i) => {
      const r = i + 2;
      return [
        it.lineNo || i + 1,
        sanitizeExcelCellText(it.itemName),
        sanitizeExcelCellText(it.unit),
        it.quantity,
        it.materialUnitRate,
        it.laborUnitRate,
        it.equipmentUnitRate,
        { f: `E${r}+F${r}+G${r}` },
        { f: `ROUND(D${r}*H${r},0)` },
        it.procuredQuantity,
        sanitizeExcelCellText(it.notes ?? ''),
      ];
    });

    const lastDataRow = Math.max(2, items.length + 1);
    const totalRowIdx = items.length + 2;
    const totalRow = [
      '',
      `SUBTOTAL ${meta.code} (${meta.shortLabel})`,
      '',
      '',
      '',
      '',
      '',
      '',
      items.length > 0 ? { f: `SUM(I2:I${lastDataRow})` } : 0,
      '',
      '',
    ];

    const wsDiv = XLSX.utils.aoa_to_sheet([headerRow, ...dataRows, totalRow]);
    wsDiv['!cols'] = [
      { wch: 6 },
      { wch: 42 },
      { wch: 10 },
      { wch: 12 },
      { wch: 16 },
      { wch: 16 },
      { wch: 16 },
      { wch: 18 },
      { wch: 20 },
      { wch: 14 },
      { wch: 28 },
    ];
    XLSX.utils.book_append_sheet(wb, wsDiv, sheetName);

    divisionSheetMeta.push({ sheetName, lastDataRow: totalRowIdx });
    divisionSummaryRows.push([
      meta.code,
      meta.label,
      sec?.status ?? 'NOT_STARTED',
      { f: `${sheetName}!I${totalRowIdx}` },
    ]);
  }

  const rab = boq.rabSummary;
  const recapRows: Array<Array<string | number | { f: string }>> = [
    ['PT SEPULUH SUMBER ANUGERAH — REKAPITULASI RAB EPC GRADE 7'],
    ['Proyek', `${boq.project.code} — ${boq.project.name}`, 'Klien', boq.project.clientName],
    ['Judul BoQ', `${boq.title} (v${boq.version})`, 'Status', boq.status],
    ['Lokasi Regional', `${boq.region.name} (${boq.region.code})`, 'IKK Mat / Lab', `${boq.region.materialIndex} / ${boq.region.laborIndex}`],
    [''],
    ['KODE', 'DIVISI PEKERJAAN', 'STATUS', 'SUBTOTAL (Rp)'],
    ...divisionSummaryRows,
    [''],
    ['REKAPITULASI BIAYA EPC', '', '', 'NILAI (Rp)'],
    ['A', 'Direct Cost (Divisi I – III)', '', { f: 'SUM(D7:D9)' }],
    ['B', 'Indirect Cost / HSE & Preliminaries (Divisi IV)', '', { f: 'D10' }],
    ['C', 'Mobilisasi Material & Alat Berat', '', rab.mobilizationTotal],
    ['D', 'Subtotal Sebelum OHP & Pajak (A + B + C)', '', { f: 'D13+D14+D15' }],
    ['E', 'Komponen Sewa Alat / Equipment (Included in A+B)', '', rab.equipmentTotal],
    ['F', `Overhead & Profit (OHP ${rab.ohpPercent}%)`, '', { f: `ROUND(D16*${rab.ohpPercent / 100},0)` }],
    ['G', `Contingency (${rab.contingencyPercent}%)`, '', { f: `ROUND(D16*${rab.contingencyPercent / 100},0)` }],
    ['H', 'Dasar Pengenaan Pajak / DPP (D + F + G)', '', { f: 'D16+D18+D19' }],
    ['I', `PPN (${rab.ppnPercent}%)`, '', { f: `ROUND(D20*${rab.ppnPercent / 100},0)` }],
    ['J', `GRAND TOTAL RAB (INC. PPN ${rab.ppnPercent}%)`, '', { f: 'D20+D21' }],
  ];

  const wsRecap = XLSX.utils.aoa_to_sheet(recapRows);
  wsRecap['!cols'] = [{ wch: 12 }, { wch: 48 }, { wch: 18 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsRecap, 'RAB_Rekapitulasi');

  // Move RAB_Rekapitulasi to first tab
  wb.SheetNames = [
    'RAB_Rekapitulasi',
    ...wb.SheetNames.filter((name) => name !== 'RAB_Rekapitulasi'),
  ];

  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}
