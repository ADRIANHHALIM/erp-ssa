import { z } from 'zod';

export type BpsSyncSource = 'BPS_LIVE_API' | 'BPS_SNAPSHOT_FALLBACK';

export interface RegionSyncInput {
  id: string;
  code: string;
  name: string;
  bpsProvinceKeyword: string | null;
  materialIndex: number | string;
}

export interface BpsRegionIndexEntry {
  regionId: string;
  code: string;
  name: string;
  matchedLabel: string;
  ikkValue: number;
  materialIndex: number;
}

export interface BpsSyncResult {
  source: BpsSyncSource;
  referenceYear: string;
  varId?: string;
  fallbackReason?: string;
  entries: BpsRegionIndexEntry[];
}

export const BPS_IKK_REFERENCE_YEAR = '2024/2025';

// Published provincial BPS IKK composite benchmarks (Makassar base 100) for deterministic offline/demo fallback
export const BPS_IKK_REFERENCE_SNAPSHOT: ReadonlyArray<{
  keyword: string;
  provinceLabel: string;
  ikkValue: number;
}> = [
  { keyword: 'banten', provinceLabel: 'Provinsi Banten', ikkValue: 99.12 },
  { keyword: 'jawa tengah', provinceLabel: 'Provinsi Jawa Tengah', ikkValue: 95.48 },
  { keyword: 'kalimantan timur', provinceLabel: 'Provinsi Kalimantan Timur', ikkValue: 114.28 },
  { keyword: 'sulawesi tengah', provinceLabel: 'Provinsi Sulawesi Tengah', ikkValue: 104.6 },
  { keyword: 'dki jakarta', provinceLabel: 'Provinsi DKI Jakarta', ikkValue: 109.65 },
  { keyword: 'jawa barat', provinceLabel: 'Provinsi Jawa Barat', ikkValue: 98.84 },
  { keyword: 'jawa timur', provinceLabel: 'Provinsi Jawa Timur', ikkValue: 98.42 },
  { keyword: 'sulawesi selatan', provinceLabel: 'Provinsi Sulawesi Selatan', ikkValue: 100.0 },
];

const BPS_FETCH_TIMEOUT_MS = 8000;

const bpsIkkValueSchema = z.number().finite().min(50).max(300);

const bpsCodeLabelSchema = z.object({
  val: z.union([z.string(), z.number()]),
  label: z.string(),
});

const bpsDataPayloadSchema = z.object({
  status: z.string().optional(),
  'data-availability': z.string().optional(),
  var: z.array(bpsCodeLabelSchema).optional(),
  turvar: z.array(bpsCodeLabelSchema).optional(),
  vervar: z.array(bpsCodeLabelSchema).min(1),
  tahun: z.array(bpsCodeLabelSchema).min(1),
  turtahun: z.array(bpsCodeLabelSchema).optional(),
  datacontent: z.record(z.string(), z.unknown()),
});

const bpsVarItemSchema = z.object({
  var_id: z.union([z.string(), z.number()]),
  title: z.string(),
});

export function redactBpsKey(input: string, apiKey?: string): string {
  let sanitized = input.replace(/\/key\/[^/\s]+/gi, '/key/[REDACTED]');
  if (apiKey && apiKey.trim().length > 0) {
    const trimmed = apiKey.trim();
    const encoded = encodeURIComponent(trimmed);
    sanitized = sanitized.split(trimmed).join('[REDACTED]').split(encoded).join('[REDACTED]');
  }
  return sanitized;
}

function cleanBpsText(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseBpsNumeric(raw: unknown): number | null {
  if (raw === null || raw === undefined || typeof raw === 'boolean') return null;

  let num: number;
  if (typeof raw === 'number') {
    num = raw;
  } else if (typeof raw === 'string') {
    const normalized = raw.replace(/\s+/g, '').replace(',', '.');
    if (!normalized) return null;
    num = Number(normalized);
  } else {
    return null;
  }

  const parsed = bpsIkkValueSchema.safeParse(num);
  return parsed.success ? Number(parsed.data.toFixed(2)) : null;
}

function extractYearRank(label: string, val: string | number): number {
  const cleaned = cleanBpsText(label);
  const yearMatch = cleaned.match(/\b(19\d{2}|20\d{2})\b/);
  if (yearMatch) return Number(yearMatch[1]);

  const numVal = Number(val);
  if (!Number.isFinite(numVal)) return 0;
  // BPS encodes recent years sequentially above 1900 (e.g. 124 -> 2024)
  return numVal >= 100 && numVal < 300 ? 1900 + numVal : numVal;
}

function findBestVervarMatch(
  vervar: Array<{ val: string | number; label: string }>,
  keyword: string
): { val: string; label: string } | null {
  const needle = keyword.trim().toLowerCase();
  if (!needle) return null;

  const candidates = vervar
    .map((item) => ({
      val: String(item.val),
      label: cleanBpsText(item.label),
      lower: cleanBpsText(item.label).toLowerCase(),
    }))
    .filter((item) => item.lower.includes(needle));

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const aExact = a.lower === needle || a.lower === `provinsi ${needle}` ? 0 : 1;
    const bExact = b.lower === needle || b.lower === `provinsi ${needle}` ? 0 : 1;
    if (aExact !== bExact) return aExact - bExact;
    return a.lower.length - b.lower.length;
  });

  return { val: candidates[0].val, label: candidates[0].label };
}

function lookupBpsCellValue(
  datacontent: Record<string, unknown>,
  vervarVal: string,
  tahunVal: string,
  varVals: string[],
  turvarVals: string[],
  turtahunVals: string[]
): number | null {
  const candidateKeys: string[] = [];

  for (const vVal of varVals) {
    for (const tvVal of turvarVals) {
      for (const ttVal of turtahunVals) {
        candidateKeys.push(`${vervarVal}${vVal}${tvVal}${tahunVal}${ttVal}`);
      }
      candidateKeys.push(`${vervarVal}${vVal}${tvVal}${tahunVal}`);
    }
    for (const ttVal of turtahunVals) {
      candidateKeys.push(`${vervarVal}${vVal}${tahunVal}${ttVal}`);
    }
    candidateKeys.push(`${vervarVal}${vVal}${tahunVal}`);
  }

  for (const tvVal of turvarVals) {
    for (const ttVal of turtahunVals) {
      candidateKeys.push(`${vervarVal}${tvVal}${tahunVal}${ttVal}`);
    }
  }
  candidateKeys.push(`${vervarVal}${tahunVal}`);

  const seen = new Set<string>();
  for (const key of candidateKeys) {
    if (seen.has(key)) continue;
    seen.add(key);
    if (!Object.prototype.hasOwnProperty.call(datacontent, key)) continue;
    const parsed = parseBpsNumeric(datacontent[key]);
    if (parsed !== null) return parsed;
  }

  return null;
}

function resolveBaseRegionCode(regions: RegionSyncInput[]): string | null {
  const exact = regions.find((r) => r.code === 'BANTEN-CIKANDE');
  if (exact) return exact.code;
  const bantenKeyword = regions.find((r) =>
    (r.bpsProvinceKeyword ?? '').toLowerCase().includes('banten')
  );
  return bantenKeyword?.code ?? regions[0]?.code ?? null;
}

function computeRelativeEntries(
  rawMatches: Array<{ region: RegionSyncInput; matchedLabel: string; ikkValue: number }>
): BpsRegionIndexEntry[] {
  const baseCode = resolveBaseRegionCode(rawMatches.map((m) => m.region));
  const baseEntry = rawMatches.find((m) => m.region.code === baseCode);
  if (!baseEntry || baseEntry.ikkValue <= 0) {
    throw new Error('Base region BANTEN-CIKANDE IKK value is missing from BPS payload.');
  }

  const baseIkk = baseEntry.ikkValue;
  return rawMatches.map((m) => ({
    regionId: m.region.id,
    code: m.region.code,
    name: m.region.name,
    matchedLabel: m.matchedLabel,
    ikkValue: Number(m.ikkValue.toFixed(2)),
    materialIndex: Number((m.ikkValue / baseIkk).toFixed(4)),
  }));
}

/**
 * Parses and validates an official BPS `model/data` JSON payload, selecting the latest year
 * with valid numeric IKK scores across `regions` and rebasing `materialIndex` to `BANTEN-CIKANDE = 1.0000`.
 */
export function parseBpsDataResponse(
  rawJson: unknown,
  regions: RegionSyncInput[],
  expectedVarId?: string
): { referenceYear: string; varId?: string; entries: BpsRegionIndexEntry[] } {
  const parsed = bpsDataPayloadSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new Error('BPS data response failed structural schema validation.');
  }

  const payload = parsed.data;
  if (payload['data-availability'] === 'list-not-available' || payload.status === 'Error') {
    throw new Error('BPS dataset reported unavailable for the requested IKK variable.');
  }

  const keywordRegions = regions.filter((r) => (r.bpsProvinceKeyword ?? '').trim().length > 0);
  const baseCode = resolveBaseRegionCode(keywordRegions);

  const sortedYears = [...payload.tahun].sort(
    (a, b) => extractYearRank(b.label, b.val) - extractYearRank(a.label, a.val)
  );

  const varVals = Array.from(
    new Set([
      ...(payload.var?.map((v) => String(v.val)) ?? []),
      ...(expectedVarId ? [expectedVarId] : []),
    ])
  );
  const turvarVals =
    payload.turvar && payload.turvar.length > 0
      ? payload.turvar.map((t) => String(t.val))
      : ['0', ''];
  const turtahunVals =
    payload.turtahun && payload.turtahun.length > 0
      ? payload.turtahun.map((t) => String(t.val))
      : ['0', ''];

  let partialCandidate: {
    referenceYear: string;
    matches: Array<{ region: RegionSyncInput; matchedLabel: string; ikkValue: number }>;
  } | null = null;

  for (const tahunItem of sortedYears) {
    const tahunVal = String(tahunItem.val);
    const matches: Array<{ region: RegionSyncInput; matchedLabel: string; ikkValue: number }> = [];

    for (const region of keywordRegions) {
      const verMatch = findBestVervarMatch(payload.vervar, region.bpsProvinceKeyword ?? '');
      if (!verMatch) continue;

      const ikkScore = lookupBpsCellValue(
        payload.datacontent,
        verMatch.val,
        tahunVal,
        varVals,
        turvarVals,
        turtahunVals
      );

      if (ikkScore !== null) {
        matches.push({
          region,
          matchedLabel: verMatch.label,
          ikkValue: ikkScore,
        });
      }
    }

    const hasBase = baseCode ? matches.some((m) => m.region.code === baseCode) : false;
    if (!hasBase || matches.length === 0) continue;

    const referenceYear = cleanBpsText(tahunItem.label);
    if (matches.length === keywordRegions.length) {
      return {
        referenceYear,
        varId: expectedVarId ?? (payload.var?.[0]?.val !== undefined ? String(payload.var[0].val) : undefined),
        entries: computeRelativeEntries(matches),
      };
    }

    if (!partialCandidate && matches.length >= 2) {
      partialCandidate = { referenceYear, matches };
    }
  }

  if (partialCandidate) {
    return {
      referenceYear: partialCandidate.referenceYear,
      varId: expectedVarId ?? (payload.var?.[0]?.val !== undefined ? String(payload.var[0].val) : undefined),
      entries: computeRelativeEntries(partialCandidate.matches),
    };
  }

  throw new Error('No BPS year contained valid numeric IKK data matching configured regions.');
}

async function discoverBpsIkkVarId(apiKey: string): Promise<string> {
  const url = `https://webapi.bps.go.id/v1/api/list/model/var/domain/0000/keyword/Kemahalan+Konstruksi/key/${encodeURIComponent(apiKey)}/`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(BPS_FETCH_TIMEOUT_MS),
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`BPS variable discovery failed with HTTP ${res.status}.`);
  }

  const json: unknown = await res.json();
  const root = json as { data?: unknown };
  const rawList = Array.isArray(root?.data)
    ? Array.isArray(root.data[1])
      ? root.data[1]
      : root.data
    : [];

  const parsedItems = rawList.flatMap((entry) => {
    const parsed = bpsVarItemSchema.safeParse(entry);
    if (!parsed.success) return [];
    const varId = String(parsed.data.var_id).trim();
    if (!/^\d+$/.test(varId)) return [];
    return [{ varId, title: cleanBpsText(parsed.data.title) }];
  });

  const matched =
    parsedItems.find((item) =>
      item.title.toLowerCase().includes('indeks kemahalan konstruksi')
    ) ?? parsedItems[0];

  if (!matched) {
    throw new Error('Unable to locate Indeks Kemahalan Konstruksi variable ID in BPS catalog.');
  }

  return matched.varId;
}

export function buildSnapshotFallback(
  regions: RegionSyncInput[],
  fallbackReason: string
): BpsSyncResult {
  const rawMatches: Array<{ region: RegionSyncInput; matchedLabel: string; ikkValue: number }> = [];

  for (const region of regions) {
    const keyword = (region.bpsProvinceKeyword ?? '').trim().toLowerCase();
    if (!keyword) continue;

    const snap = BPS_IKK_REFERENCE_SNAPSHOT.find(
      (entry) => entry.keyword === keyword || entry.provinceLabel.toLowerCase().includes(keyword)
    );
    if (!snap) continue;

    const validatedIkk = bpsIkkValueSchema.parse(snap.ikkValue);
    rawMatches.push({
      region,
      matchedLabel: snap.provinceLabel,
      ikkValue: validatedIkk,
    });
  }

  return {
    source: 'BPS_SNAPSHOT_FALLBACK',
    referenceYear: BPS_IKK_REFERENCE_YEAR,
    fallbackReason,
    entries: computeRelativeEntries(rawMatches),
  };
}

/**
 * Fetches live provincial BPS IKK scores when `BPS_API_KEY` is configured and reachable within 8s;
 * otherwise falls back transparently to the documented official BPS IKK reference snapshot.
 */
export async function fetchBpsIkkIndices(regions: RegionSyncInput[]): Promise<BpsSyncResult> {
  const apiKey = process.env.BPS_API_KEY?.trim() ?? '';
  if (!apiKey) {
    return buildSnapshotFallback(
      regions,
      'BPS_API_KEY is not configured; applied official BPS IKK reference snapshot.'
    );
  }

  try {
    const configuredVarId = process.env.BPS_IKK_VAR_ID?.trim() ?? '';
    const varId =
      configuredVarId && /^\d+$/.test(configuredVarId)
        ? configuredVarId
        : await discoverBpsIkkVarId(apiKey);

    const dataUrl = `https://webapi.bps.go.id/v1/api/list/model/data/lang/ind/domain/0000/var/${encodeURIComponent(varId)}/key/${encodeURIComponent(apiKey)}/`;
    const res = await fetch(dataUrl, {
      signal: AbortSignal.timeout(BPS_FETCH_TIMEOUT_MS),
      cache: 'no-store',
    });

    if (!res.ok) {
      throw new Error(`BPS data endpoint returned HTTP ${res.status}.`);
    }

    const rawJson: unknown = await res.json();
    const parsed = parseBpsDataResponse(rawJson, regions, varId);

    return {
      source: 'BPS_LIVE_API',
      referenceYear: parsed.referenceYear,
      varId: parsed.varId ?? varId,
      entries: parsed.entries,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Unknown BPS Web API error';
    const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    const safeReason = isTimeout
      ? 'BPS Web API request timed out after 8s; applied official BPS IKK reference snapshot.'
      : `${redactBpsKey(rawMsg, apiKey)} Applied official BPS IKK reference snapshot.`;

    console.warn(`[BPS Sync Fallback] ${redactBpsKey(rawMsg, apiKey)}`);
    return buildSnapshotFallback(regions, safeReason);
  }
}
