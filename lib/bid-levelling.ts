export type LevellingLine = { boqItemId: string; unitPrice: number | null; vendorQty?: number | null; vendorUnit?: string | null; conversionFactor?: number | null; isNoQuote: boolean; formulaErrorFlag: boolean; isAbnormallyLow?: boolean };
export type LevellingSubmission = { id: string; supplierId: string; supplierName: string; tbeStatus: 'PENDING' | 'PASSED' | 'FAILED'; taxMode: 'EXCLUDE_PPN' | 'INCLUDE_PPN'; lines: LevellingLine[] };
export type LevellingBoqItem = { id: string; itemCode?: string | null; itemName: string; unit: string; quantity: number; unitRate: number };
export type LevellingOptions = { ppnRate?: number; conversionOverrides?: Record<string, number>; priceOverrides?: Record<string, number>; mode?: 'LUMP_SUM' | 'SPLIT_AWARD'; assignments?: Record<string, string> };
type NormalizedLine = { boqItemId: string; quantity: number; unitPrice: number | null; lineTotal: number | null; deviationPct: number | null; isAbnormallyLow: boolean; isNoQuote: boolean; formulaErrorFlag: boolean };
type NormalizedBid = { submission: LevellingSubmission; lines: NormalizedLine[]; isIncompleteBid: boolean; total: number; totalDeviationPct: number | null; isAbnormallyLow: boolean };
function median(values: number[]): number | null { const sorted = values.filter(Number.isFinite).sort((a, b) => a - b); if (!sorted.length) return null; const mid = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2; }
export function levelBids(boqItems: LevellingBoqItem[], submissions: LevellingSubmission[], options: LevellingOptions = {}) {
  const ppnRate = options.ppnRate ?? 11;
  const inputLines = submissions.map((submission) => {
    const lines = new Map(submission.lines.map((line) => [line.boqItemId, line]));
    return { submission, lines };
  });
  const eligible = inputLines.filter(({ submission }) => submission.tbeStatus === 'PASSED');
  const normalized: NormalizedBid[] = inputLines.map(({ submission, lines }) => {
    const normalizedLines: NormalizedLine[] = boqItems.map((item) => {
      const line = lines.get(item.id);
      if (!line) return { boqItemId: item.id, quantity: item.quantity, unitPrice: null, lineTotal: null, deviationPct: null, isAbnormallyLow: false, isNoQuote: true, formulaErrorFlag: false };
      const rawPrice = options.priceOverrides?.[submission.id + ':' + item.id] ?? line.unitPrice;
      const factor = options.conversionOverrides?.[submission.id + ':' + item.id] ?? line.conversionFactor ?? 1;
      const taxMultiplier = submission.taxMode === 'INCLUDE_PPN' ? 1 + ppnRate / 100 : 1;
      const unitPrice = rawPrice !== null && Number.isFinite(rawPrice) && factor > 0 ? rawPrice / taxMultiplier / factor : null;
      return { boqItemId: item.id, quantity: item.quantity, unitPrice, lineTotal: unitPrice === null ? null : unitPrice * item.quantity, deviationPct: null, isAbnormallyLow: false, isNoQuote: line.isNoQuote || unitPrice === null, formulaErrorFlag: line.formulaErrorFlag };
    });
    const incomplete = normalizedLines.some((line) => line.isNoQuote || line.formulaErrorFlag);
    const total = normalizedLines.reduce((sum, line) => sum + (line.lineTotal ?? 0), 0);
    return { submission, lines: normalizedLines, isIncompleteBid: incomplete, total, totalDeviationPct: null, isAbnormallyLow: false };
  });
  for (const item of boqItems) {
    const lineBenchmarks = eligible.flatMap(({ submission, lines }) => {
      const line = lines.get(item.id);
      if (!line || line.isNoQuote || line.formulaErrorFlag || line.unitPrice === null) return [];
      const factor = options.conversionOverrides?.[submission.id + ':' + item.id] ?? line.conversionFactor ?? 1;
      const tax = submission.taxMode === 'INCLUDE_PPN' ? 1 + ppnRate / 100 : 1;
      const price = (options.priceOverrides?.[submission.id + ':' + item.id] ?? line.unitPrice) / tax / factor;
      return Number.isFinite(price) ? [price] : [];
    });
    const benchmark = (lineBenchmarks.length >= 2 ? median(lineBenchmarks) : null) ?? item.unitRate;
    for (const bid of normalized) {
      const line = bid.lines.find((entry) => entry.boqItemId === item.id)!;
      if (line.unitPrice !== null) {
        line.deviationPct = benchmark ? (line.unitPrice - benchmark) / benchmark * 100 : null;
        line.isAbnormallyLow = line.unitPrice <= benchmark * 0.75;
      }
    }
  }
  const candidates = normalized.filter(({ submission }) => submission.tbeStatus === 'PASSED');
  const compliantTotals = candidates.filter((bid) => !bid.isIncompleteBid).map((bid) => bid.total);
  const totalBenchmark = compliantTotals.length >= 2 ? median(compliantTotals)! : boqItems.reduce((sum, item) => sum + item.quantity * item.unitRate, 0);
  for (const bid of normalized) {
    const deviationPct = totalBenchmark ? (bid.total - totalBenchmark) / totalBenchmark * 100 : null;
    const isAbnormallyLow = bid.total <= totalBenchmark * 0.75;
    bid.lines = bid.lines.map((line) => ({ ...line, isAbnormallyLow: line.isAbnormallyLow }));
    bid.totalDeviationPct = deviationPct;
    bid.isAbnormallyLow = isAbnormallyLow;
  }
  const lumpSumRanking = normalized.filter((bid) => bid.submission.tbeStatus === 'PASSED' && !bid.isIncompleteBid).sort((a, b) => a.total - b.total).map((bid, index) => ({ rank: index + 1, ...bid }));
  const splitAward = boqItems.map((item) => {
    const optionsForLine = candidates.flatMap((bid) => {
      const line = bid.lines.find((entry) => entry.boqItemId === item.id)!;
      return line.unitPrice === null || line.isNoQuote || line.formulaErrorFlag ? [] : [{ supplierId: bid.submission.supplierId, supplierName: bid.submission.supplierName, unitPrice: line.unitPrice, lineTotal: line.lineTotal!, isAbnormallyLow: line.isAbnormallyLow }];
    }).sort((a, b) => a.unitPrice - b.unitPrice);
    const assigned = options.assignments?.[item.id];
    const winner = assigned ? optionsForLine.find((candidate) => candidate.supplierId === assigned) ?? null : optionsForLine[0] ?? null;
    return { boqItemId: item.id, winner, candidates: optionsForLine };
  });
  const budget = boqItems.reduce((sum, item) => sum + item.quantity * item.unitRate, 0);
  const splitTotal = splitAward.reduce((sum, line) => sum + (line.winner?.lineTotal ?? 0), 0);
  return { ppnRate, ownerEstimateTotal: budget, lumpSumRanking, excluded: normalized.filter((bid) => bid.submission.tbeStatus !== 'PASSED').map(({ submission, isIncompleteBid }) => ({ supplierId: submission.supplierId, supplierName: submission.supplierName, tbeStatus: submission.tbeStatus, isIncompleteBid })), splitAward, splitAwardTotal: splitTotal, splitAwardSavings: budget - splitTotal };
}
