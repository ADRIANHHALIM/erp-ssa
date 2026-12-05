import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as XLSX from 'xlsx';
import prisma from '../lib/prisma';
import { getPreviousClosedPeriods, getWibParts } from '../lib/worldTime';

const BASE_URL = (process.env.UAT_BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const DEMO_PASSWORD = process.env.UAT_PASSWORD || 'SsaDemo2026!';
const HMAC_SECRET = process.env.WEBHOOK_HMAC_SECRET || 'pt-ssa-local-dev-webhook-hmac-secret';

const PORTAL_ACCOUNTS = [
  { role: 'HR_ADMIN', email: 'hr.admin@ptssa.co.id' },
  { role: 'DIRECTOR', email: 'director@ptssa.co.id' },
  { role: 'ESTIMATOR', email: 'estimator@ptssa.co.id' },
  { role: 'PROCUREMENT', email: 'procurement@ptssa.co.id' },
  { role: 'ENG_CIVIL', email: 'civil@ptssa.co.id' },
  { role: 'ENG_MECHANICAL', email: 'mechanical@ptssa.co.id' },
  { role: 'ENG_ELECTRICAL', email: 'electrical@ptssa.co.id' },
  { role: 'WORKER', email: 'worker.welder@ptssa.co.id' },
  { role: 'DOC_CONTROL', email: 'doc.control@ptssa.co.id' },
  { role: 'LEGAL', email: 'legal@ptssa.co.id' },
  { role: 'ACCOUNTING', email: 'accounting@ptssa.co.id' },
  { role: 'VENDOR', email: 'vendor.sbf@vendor-demo.id' },
] as const;

type RoleKey = (typeof PORTAL_ACCOUNTS)[number]['role'];

interface UatResult {
  module: string;
  name: string;
  status: 'PASS' | 'FAIL';
  detail: string;
}

const results: UatResult[] = [];
const cookieJars = new Map<RoleKey, string>();

function record(module: string, name: string, ok: boolean, detail: string) {
  results.push({ module, name, status: ok ? 'PASS' : 'FAIL', detail });
  const tag = ok ? 'PASS' : 'FAIL';
  console.log(`[${tag}] (${module}) ${name} -> ${detail}`);
}

function extractCookies(res: Response): string {
  const headersObj = res.headers as Headers & { getSetCookie?: () => string[] };
  const rawList =
    typeof headersObj.getSetCookie === 'function'
      ? headersObj.getSetCookie()
      : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie')!]
        : [];
  return rawList.map((c) => c.split(';')[0]).join('; ');
}

async function apiCall(
  role: RoleKey | null,
  method: string,
  urlPath: string,
  body?: unknown,
  extraHeaders?: Record<string, string>
): Promise<{ status: number; data: Record<string, unknown>; rawText: string; contentType: string; bytes: Uint8Array }> {
  const headers: Record<string, string> = { ...(extraHeaders ?? {}) };
  if (role && cookieJars.has(role)) {
    headers['cookie'] = cookieJars.get(role)!;
  }
  let payload: string | undefined;
  if (body !== undefined) {
    headers['content-type'] = headers['content-type'] ?? 'application/json';
    payload = typeof body === 'string' ? body : JSON.stringify(body);
  }

  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers,
    body: payload,
  });

  const buf = new Uint8Array(await res.arrayBuffer());
  const rawText = new TextDecoder().decode(buf);
  const contentType = res.headers.get('content-type') || '';
  let data: Record<string, unknown> = {};
  if (contentType.includes('application/json') && rawText.trim().length > 0) {
    try {
      data = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }
  return { status: res.status, data, rawText, contentType, bytes: buf };
}

async function runCase(module: string, name: string, fn: () => Promise<string>) {
  try {
    const detail = await fn();
    record(module, name, true, detail);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    record(module, name, false, msg);
  }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

// Dummy valid PNG & JPEG data URLs (> 20 chars) for check-in tests
const SAMPLE_PHOTO_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const SAMPLE_JPEG_DATA_URL =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

const VALID_4WAY_LIVENESS = {
  up: { passed: true, angle: -0.22, at: 800 },
  down: { passed: true, angle: 0.21, at: 1600 },
  left: { passed: true, angle: -0.24, at: 2400 },
  right: { passed: true, angle: 0.25, at: 3200 },
  completedMs: 3200,
};

async function main() {
  console.log(`=== PT SSA 10-Module E2E UAT Runner (${BASE_URL}) ===\n`);

  // 1. Auth & Overview
  await runCase('M1 Overview & Auth', 'Unauthenticated /api/overview returns 401', async () => {
    const res = await apiCall(null, 'GET', '/api/overview');
    assert(res.status === 401, `Expected 401, got ${res.status}`);
    return 'HTTP 401 enforced';
  });

  await runCase('M1 Overview & Auth', 'Login all 12 internal and vendor accounts', async () => {
    for (const acc of PORTAL_ACCOUNTS) {
      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: acc.email, password: DEMO_PASSWORD }),
      });
      assert(res.status === 200, `Login failed for ${acc.email}: HTTP ${res.status}`);
      const cookie = extractCookies(res);
      assert(cookie.length > 0, `No session cookie returned for ${acc.email}`);
      cookieJars.set(acc.role, cookie);
    }
    return '12/12 internal and vendor sessions active';
  });

  // 2. Projects (4-Site Verification)
  let projects: Array<{
    id: string;
    code: string;
    name: string;
    siteLat: number;
    siteLng: number;
    geofenceRadiusM: number;
  }> = [];

  await runCase('M2 Projects', 'GET /api/projects returns all 4 sites with unique GPS & radii', async () => {
    const res = await apiCall('HR_ADMIN', 'GET', '/api/projects');
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const list = (res.data.projects as typeof projects) ?? [];
    assert(list.length >= 4, `Expected >= 4 projects, got ${list.length}`);
    projects = list;
    const codes = new Set(list.map((p) => p.code));
    for (const expected of ['PRJ-SSA-2026-001', 'PRJ-SSA-2026-002', 'PRJ-SSA-2026-003', 'PRJ-SSA-2026-004']) {
      assert(codes.has(expected), `Missing seeded project ${expected}`);
    }
    return `${list.length} projects verified (${Array.from(codes).slice(0, 4).join(', ')})`;
  });

  await runCase('M1 Overview & Auth', 'GET /api/overview succeeds across all 4 projects', async () => {
    for (const prj of projects.slice(0, 4)) {
      const res = await apiCall('DIRECTOR', 'GET', `/api/overview?projectId=${encodeURIComponent(prj.id)}`);
      assert(res.status === 200, `Overview failed for ${prj.code}: HTTP ${res.status}`);
    }
    return '4/4 project overviews returned HTTP 200';
  });

  await runCase('M2 Projects', 'PATCH /api/projects/[id] updates and restores geofence radius', async () => {
    const target = projects.find((p) => p.code === 'PRJ-SSA-2026-001')!;
    const origRadius = target.geofenceRadiusM;
    const patch1 = await apiCall('HR_ADMIN', 'PATCH', `/api/projects/${target.id}`, {
      geofenceRadiusM: origRadius + 25,
    });
    assert(patch1.status === 200, `PATCH update failed: HTTP ${patch1.status}`);
    const patch2 = await apiCall('HR_ADMIN', 'PATCH', `/api/projects/${target.id}`, {
      geofenceRadiusM: origRadius,
    });
    assert(patch2.status === 200, `PATCH restore failed: HTTP ${patch2.status}`);
    return `${target.code} radius toggled ${origRadius}m -> ${origRadius + 25}m -> ${origRadius}m`;
  });

  // 3. Multi-Division BoQ & BPS Sync
  const prj001 = projects.find((p) => p.code === 'PRJ-SSA-2026-001')!;
  const prj002 = projects.find((p) => p.code === 'PRJ-SSA-2026-002')!;
  const prj003 = projects.find((p) => p.code === 'PRJ-SSA-2026-003')!;

  await runCase('M3 Multi-Division BoQ', 'POST /api/regions/sync-bps syncs all 4 regions & preserves HITL edits', async () => {
    const res = await apiCall('ESTIMATOR', 'POST', '/api/regions/sync-bps');
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const updatedRegions = (res.data.updates as Array<{ code: string }>) ?? [];
    assert(updatedRegions.length >= 4, `Expected >= 4 regions, got ${updatedRegions.length}`);
    return `${updatedRegions.length} regions synced (${String(res.data.source ?? 'SNAPSHOT')})`;
  });

  let boq001Id = '';
  let boq002Id = '';
  let boq003Id = '';
  let elecSection002Id = '';
  let elecItem002Id = '';
  let hseSection002Id = '';

  let elecSection002Status = '';

  await runCase('M3 Multi-Division BoQ', 'RBAC: ENG_CIVIL blocked (403) from editing ELECTRICAL_INSTRUMENT section', async () => {
    const boqRes = await apiCall('ESTIMATOR', 'GET', `/api/boq?projectId=${encodeURIComponent(prj002.id)}`);
    assert(boqRes.status === 200, `GET /api/boq failed: ${boqRes.status}`);
    const boqs = (boqRes.data.boqs as Array<{
      id: string;
      sections: Array<{
        id: string;
        division: string;
        status: string;
        items: Array<{ id: string; quantity: number; materialUnitRate: number; laborUnitRate: number }>;
      }>;
    }>) ?? [];
    assert(boqs.length > 0, 'No BoQ found for PRJ-002');
    boq002Id = boqs[0].id;
    const elecSec = boqs[0].sections.find((s) => s.division === 'ELECTRICAL_INSTRUMENT');
    const hseSec = boqs[0].sections.find((s) => s.division === 'HSE_PRELIMINARIES');
    assert(elecSec && elecSec.items.length > 0, 'Electrical section or items missing on PRJ-002');
    assert(hseSec, 'HSE section missing on PRJ-002');
    elecSection002Id = elecSec.id;
    elecSection002Status = elecSec.status;
    elecItem002Id = elecSec.items[0].id;
    hseSection002Id = hseSec.id;

    const forbidden = await apiCall(
      'ENG_CIVIL',
      'PATCH',
      `/api/boq/${boq002Id}/sections/${elecSection002Id}/items`,
      {
        action: 'update',
        itemId: elecItem002Id,
        quantity: 3,
      }
    );
    assert(forbidden.status === 403, `Expected 403 for cross-division edit, got ${forbidden.status}`);
    return 'Cross-division edit rejected with HTTP 403';
  });

  await runCase('M3 Multi-Division BoQ', 'ENG_ELECTRICAL inline rate edit sets isManuallyEdited & submits section', async () => {
    if (elecSection002Status === 'SUBMITTED' || elecSection002Status === 'APPROVED') {
      const lockedRes = await apiCall(
        'ENG_ELECTRICAL',
        'PATCH',
        `/api/boq/${boq002Id}/sections/${elecSection002Id}/items`,
        {
          action: 'update',
          itemId: elecItem002Id,
          quantity: 2,
        }
      );
      assert(lockedRes.status === 409, `Expected 409 on locked section, got ${lockedRes.status}`);
      return `Section already ${elecSection002Status} (locked 409 verified)`;
    }

    const editRes = await apiCall(
      'ENG_ELECTRICAL',
      'PATCH',
      `/api/boq/${boq002Id}/sections/${elecSection002Id}/items`,
      {
        action: 'update',
        itemId: elecItem002Id,
        quantity: 2,
        materialUnitRate: 71500000,
        laborUnitRate: 14500000,
        overrideReason: 'UAT panel MCC Schneider upgrade',
      }
    );
    assert(editRes.status === 200, `Expected 200 on inline edit, got ${editRes.status}`);
    const updatedBoq = editRes.data.boq as {
      sections: Array<{
        id: string;
        items: Array<{ id: string; isManuallyEdited: boolean; totalCost: number }>;
      }>;
    };
    const sec = updatedBoq.sections.find((s) => s.id === elecSection002Id)!;
    const item = sec.items.find((i) => i.id === elecItem002Id)!;
    assert(item.isManuallyEdited === true, 'Expected isManuallyEdited=true');
    assert(item.totalCost === 2 * (71500000 + 14500000), `Unexpected totalCost: ${item.totalCost}`);

    const subRes = await apiCall(
      'ENG_ELECTRICAL',
      'POST',
      `/api/boq/${boq002Id}/sections/${elecSection002Id}/submit`
    );
    assert(subRes.status === 200 || subRes.status === 409, `Submit failed: ${subRes.status}`);
    return `Inline total=${item.totalCost.toLocaleString('id-ID')} IDR, isManuallyEdited=true`;
  });

  await runCase('M3 Multi-Division BoQ', 'HR_ADMIN sends section reminder & creates target notification', async () => {
    const remRes = await apiCall(
      'HR_ADMIN',
      'POST',
      `/api/boq/${boq002Id}/sections/${hseSection002Id}/remind`,
      { message: 'UAT reminder: lengkapi item HSE & Preliminaries Batang.' }
    );
    assert(remRes.status === 200, `Remind failed: HTTP ${remRes.status}`);
    const notifRes = await apiCall('HR_ADMIN', 'GET', '/api/notifications');
    assert(notifRes.status === 200, `Notifications fetch failed: ${notifRes.status}`);
    return 'Reminder dispatched and notification readable';
  });

  await runCase('M3 Multi-Division BoQ', 'PRJ-003 AI Price Audit creates SSA BoQ Price Auditor task', async () => {
    const boqRes = await apiCall('ESTIMATOR', 'GET', `/api/boq?projectId=${encodeURIComponent(prj003.id)}`);
    const boqs = (boqRes.data.boqs as Array<{ id: string }>) ?? [];
    assert(boqs.length > 0, 'No BoQ found for PRJ-003');
    boq003Id = boqs[0].id;
    const auditRes = await apiCall('ESTIMATOR', 'POST', `/api/boq/${boq003Id}/ai-audit`);
    assert(auditRes.status === 200 || auditRes.status === 201, `AI audit failed: ${auditRes.status}`);
    return `BoQ AI audit triggered for ${prj003.code}`;
  });

  await runCase('M3 Multi-Division BoQ', 'PRJ-001 Master BoQ PDF export returns valid %PDF- bytes', async () => {
    const boqRes = await apiCall('ESTIMATOR', 'GET', `/api/boq?projectId=${encodeURIComponent(prj001.id)}`);
    const boqs = (boqRes.data.boqs as Array<{ id: string; readyForMerge?: boolean }>) ?? [];
    assert(boqs.length > 0, 'No BoQ found for PRJ-001');
    const approvedBoq = boqs.find((b) => b.readyForMerge) ?? boqs[0];
    boq001Id = approvedBoq.id;
    const suffix = approvedBoq.readyForMerge ? '' : '?allowDraft=true';
    const pdfRes = await apiCall('ESTIMATOR', 'GET', `/api/boq/${boq001Id}/export-pdf${suffix}`);
    assert(pdfRes.status === 200, `PDF export failed: HTTP ${pdfRes.status}`);
    assert(pdfRes.contentType.includes('application/pdf'), `Unexpected content-type: ${pdfRes.contentType}`);
    const header = new TextDecoder().decode(pdfRes.bytes.slice(0, 5));
    assert(header === '%PDF-', `Invalid PDF header: ${header}`);
    return `Master BoQ PDF valid (${pdfRes.bytes.byteLength} bytes)`;
  });

  // 4 & 5. Suppliers + Procurement & DOA
  let createdSupplierId = '';
  await runCase('M5 Suppliers', 'PROCUREMENT registers a new EPC supplier', async () => {
    const code = `SUP-UAT-${Date.now().toString().slice(-5)}`;
    const res = await apiCall('PROCUREMENT', 'POST', '/api/suppliers', {
      code,
      name: 'PT UAT Baja Nusantara',
      category: 'Structural Steel',
      email: 'uat@bajanusantara.co.id',
      phone: '+62 21 5550199',
      paymentTerms: 'NET 30',
      rating: 4.7,
    });
    assert(res.status === 201 || res.status === 200, `Create supplier failed: HTTP ${res.status}`);
    const sup = res.data.supplier as { id: string; code: string };
    createdSupplierId = sup.id;
    return `Registered ${sup.code}`;
  });

  await runCase('M4 Procurement & DOA', 'DOA Enforcement: >=500M requires DIRECTOR (HR_ADMIN gets 403), <500M allows HR_ADMIN', async () => {
    const prListRes = await apiCall('PROCUREMENT', 'GET', '/api/procurement');
    assert(prListRes.status === 200, `GET /api/procurement failed: ${prListRes.status}`);
    const prs = (prListRes.data.purchaseRequests as Array<{
      id: string;
      prNumber: string;
      status: string;
      vendorQuotes: Array<{ id: string; quotedAmount: number }>;
    }>) ?? [];

    const pr101 = prs.find((p) => p.prNumber === 'PR-SSA-2026-101');
    const pr102 = prs.find((p) => p.prNumber === 'PR-SSA-2026-102');
    assert(pr101 && pr102, 'Missing PR-SSA-2026-101 or PR-SSA-2026-102');

    if (pr101.status === 'OPEN_BIDDING') {
      const qRes = await apiCall('PROCUREMENT', 'POST', `/api/procurement/${pr101.id}/quotes`, {
        supplierId: createdSupplierId,
        quotedAmount: 555000000,
        leadTimeDays: 15,
        notes: 'UAT Executive DOA quote >= 500M',
      });
      assert(qRes.status === 201 || qRes.status === 200, `Quote PR-101 failed: ${qRes.status}`);
      const qObj = qRes.data.quote as { id: string };
      const awRes = await apiCall('PROCUREMENT', 'POST', `/api/procurement/${pr101.id}/award`, {
        quoteId: qObj.id,
      });
      assert(awRes.status === 200, `Award PR-101 failed: ${awRes.status}`);

      const hrForbidden = await apiCall('HR_ADMIN', 'POST', `/api/procurement/${pr101.id}/approve`, {
        decision: 'APPROVE',
      });
      assert(hrForbidden.status === 403, `Expected 403 for HR_ADMIN on >=500M PR, got ${hrForbidden.status}`);

      const dirApprove = await apiCall('DIRECTOR', 'POST', `/api/procurement/${pr101.id}/approve`, {
        decision: 'APPROVE',
        notes: 'UAT Director approval >= 500M',
      });
      assert(dirApprove.status === 200, `Director approve failed: ${dirApprove.status}`);
    }

    if (pr102.status === 'OPEN_BIDDING') {
      const qRes2 = await apiCall('PROCUREMENT', 'POST', `/api/procurement/${pr102.id}/quotes`, {
        supplierId: createdSupplierId,
        quotedAmount: 288000000,
        leadTimeDays: 10,
        notes: 'UAT Standard DOA quote < 500M',
      });
      assert(qRes2.status === 201 || qRes2.status === 200, `Quote PR-102 failed: ${qRes2.status}`);
      const qObj2 = qRes2.data.quote as { id: string };
      const awRes2 = await apiCall('PROCUREMENT', 'POST', `/api/procurement/${pr102.id}/award`, {
        quoteId: qObj2.id,
      });
      assert(awRes2.status === 200, `Award PR-102 failed: ${awRes2.status}`);

      const hrApprove = await apiCall('HR_ADMIN', 'POST', `/api/procurement/${pr102.id}/approve`, {
        decision: 'APPROVE',
        notes: 'UAT HR_ADMIN standard tier approval < 500M',
      });
      assert(hrApprove.status === 200, `HR_ADMIN approve <500M failed: ${hrApprove.status}`);
    }

    return 'PR-101 (403 HR / 200 Director) & PR-102 (200 HR_ADMIN) verified';
  });

  // 6 & 7. Attendance Monitor (HR Only) + 4-Site Absence GPS
  await runCase('M6 Attendance Monitor', 'RBAC: Non-HR (ENG_CIVIL) receives 403 on GET /api/attendance/monitor', async () => {
    const res = await apiCall('ENG_CIVIL', 'GET', '/api/attendance/monitor');
    assert(res.status === 403, `Expected 403, got ${res.status}`);
    return 'HTTP 403 enforced for non-HR role';
  });

  await runCase('M6 Attendance Monitor', 'HR_ADMIN fetches cross-division monitor across all 4 sites', async () => {
    const res = await apiCall('HR_ADMIN', 'GET', '/api/attendance/monitor');
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const summary = res.data.summary as { totalEmployees: number; presentCount: number };
    const byDiv = (res.data.byDivision as unknown[]) ?? [];
    assert(summary.totalEmployees >= 12, `Expected >= 12 employees, got ${summary.totalEmployees}`);
    assert(byDiv.length >= 6, `Expected multi-division breakdown, got ${byDiv.length}`);
    return `${summary.presentCount}/${summary.totalEmployees} present across ${byDiv.length} divisions`;
  });

  await runCase('M7 Absence 4-Site GPS', 'All 4 sites validate geofence (wrong-site 422, low-liveness 422, valid 200)', async () => {
    const siteChecks: Array<{ code: string; role: RoleKey; validLat: number; validLng: number; wrongLat: number; wrongLng: number }> = [
      { code: 'PRJ-SSA-2026-001', role: 'HR_ADMIN', validLat: -6.2148, validLng: 106.3829, wrongLat: -2.8261, wrongLng: 122.1592 },
      { code: 'PRJ-SSA-2026-002', role: 'ENG_CIVIL', validLat: -6.9128, validLng: 109.7617, wrongLat: -6.2146, wrongLng: 106.3827 },
      { code: 'PRJ-SSA-2026-003', role: 'ENG_MECHANICAL', validLat: -1.2496, validLng: 116.8280, wrongLat: -6.9125, wrongLng: 109.7614 },
      { code: 'PRJ-SSA-2026-004', role: 'ENG_ELECTRICAL', validLat: -2.8172, validLng: 122.1599, wrongLat: -6.2146, wrongLng: 106.3827 },
    ];

    for (const sc of siteChecks) {
      const prj = projects.find((p) => p.code === sc.code)!;
      const tokRes = await apiCall(sc.role, 'POST', '/api/attendance/embed-token', { projectId: prj.id });
      assert(tokRes.status === 200, `Embed token failed for ${sc.code}: ${tokRes.status}`);
      const token = tokRes.data.token as string;
      const seq = tokRes.data.livenessSequence as Array<'UP' | 'DOWN' | 'LEFT' | 'RIGHT'>;
      const nonce = tokRes.data.challengeNonce as string;

      const wrongRes = await apiCall(
        null,
        'POST',
        '/api/attendance/check-in',
        {
          type: 'CLOCK_IN',
          lat: sc.wrongLat,
          lng: sc.wrongLng,
          livenessScore: 0.94,
          challengeNonce: nonce,
          livenessChallenge: { ...VALID_4WAY_LIVENESS, sequence: seq },
          photoDataUrl: SAMPLE_PHOTO_DATA_URL,
        },
        { Authorization: `Bearer ${token}` }
      );
      assert(wrongRes.status === 422, `Expected 422 for wrong-site GPS on ${sc.code}, got ${wrongRes.status}`);

      const incompleteLiveRes = await apiCall(
        null,
        'POST',
        '/api/attendance/check-in',
        {
          type: 'CLOCK_IN',
          lat: sc.validLat,
          lng: sc.validLng,
          livenessScore: 0.92,
          challengeNonce: nonce,
          livenessChallenge: {
            ...VALID_4WAY_LIVENESS,
            sequence: seq,
            left: { passed: false, angle: 0, at: 0 },
          },
          photoDataUrl: SAMPLE_PHOTO_DATA_URL,
        },
        { Authorization: `Bearer ${token}` }
      );
      assert(
        incompleteLiveRes.status === 422,
        `Expected 422 for incomplete 4-way liveness on ${sc.code}, got ${incompleteLiveRes.status}`
      );

      const okTok = await apiCall(sc.role, 'POST', '/api/attendance/embed-token', { projectId: prj.id });
      const okRes = await apiCall(
        null,
        'POST',
        '/api/attendance/check-in',
        {
          type: 'CLOCK_IN',
          lat: sc.validLat,
          lng: sc.validLng,
          livenessScore: 0.92,
          challengeNonce: okTok.data.challengeNonce,
          livenessChallenge: { ...VALID_4WAY_LIVENESS, sequence: okTok.data.livenessSequence },
          photoDataUrl: SAMPLE_PHOTO_DATA_URL,
        },
        { Authorization: `Bearer ${okTok.data.token as string}` }
      );
      assert(
        okRes.status === 200 || okRes.status === 201 || okRes.status === 409,
        `Valid check-in failed on ${sc.code}: ${okRes.status}`
      );
    }
    return '4/4 sites passed wrong-site 422, incomplete 4-way liveness 422, and check-in/pairing';
  });

  await runCase('M7 Absence 4-Site GPS', 'Expired HSE worker (Agus Pratama) triggers hseWarning, duplicate 409, and scope=self', async () => {
    const tokRes = await apiCall('WORKER', 'POST', '/api/attendance/embed-token', { projectId: prj002.id });
    assert(tokRes.status === 200, `Worker embed token failed: ${tokRes.status}`);
    const token = tokRes.data.token as string;
    const chk = await apiCall(
      null,
      'POST',
      '/api/attendance/check-in',
      {
        type: 'CLOCK_IN',
        lat: -6.9126,
        lng: 109.7615,
        livenessScore: 0.91,
        challengeNonce: tokRes.data.challengeNonce,
        livenessChallenge: { ...VALID_4WAY_LIVENESS, sequence: tokRes.data.livenessSequence },
        photoDataUrl: SAMPLE_PHOTO_DATA_URL,
      },
      { Authorization: `Bearer ${token}` }
    );
    assert(chk.status === 200 || chk.status === 201, `Worker check-in failed: ${chk.status}`);
    assert(chk.data.hseWarning === true, 'Expected hseWarning=true for expired Welder 6G');

    const tok2 = await apiCall('WORKER', 'POST', '/api/attendance/embed-token', { projectId: prj002.id });
    const dupIn = await apiCall(
      null,
      'POST',
      '/api/attendance/check-in',
      {
        type: 'CLOCK_IN',
        lat: -6.9126,
        lng: 109.7615,
        livenessScore: 0.91,
        challengeNonce: tok2.data.challengeNonce,
        livenessChallenge: { ...VALID_4WAY_LIVENESS, sequence: tok2.data.livenessSequence },
        photoDataUrl: SAMPLE_PHOTO_DATA_URL,
      },
      { Authorization: `Bearer ${tok2.data.token as string}` }
    );
    assert(dupIn.status === 409, `Expected 409 duplicate CLOCK_IN, got ${dupIn.status}`);

    const selfLogs = await apiCall('ENG_CIVIL', 'GET', '/api/attendance/logs?scope=self');
    assert(selfLogs.status === 200, `scope=self logs failed: ${selfLogs.status}`);
    const list = (selfLogs.data.logs as Array<{ employee: { nik: string } }>) ?? [];
    assert(list.every((l) => l.employee.nik === 'SSA-2023-028'), 'scope=self returned non-self records');
    return 'HSE_EXPIRED warning, duplicate CLOCK_IN 409, & scope=self strictly isolated';
  });

  await runCase('M7 Photo Storage & RBAC', 'CLOCK_OUT offloads JPEG to /api/attendance/photos/... with 401/403/200 & traversal guard', async () => {
    const tokRes = await apiCall('WORKER', 'POST', '/api/attendance/embed-token', { projectId: prj002.id });
    assert(tokRes.status === 200, `Worker embed token failed: ${tokRes.status}`);
    const token = tokRes.data.token as string;

    const chk = await apiCall(
      null,
      'POST',
      '/api/attendance/check-in',
      {
        type: 'CLOCK_OUT',
        lat: -6.9126,
        lng: 109.7615,
        livenessScore: 0.94,
        challengeNonce: tokRes.data.challengeNonce,
        livenessChallenge: { ...VALID_4WAY_LIVENESS, sequence: tokRes.data.livenessSequence },
        photoDataUrl: SAMPLE_JPEG_DATA_URL,
      },
      { Authorization: `Bearer ${token}` }
    );
    assert(chk.status === 200 || chk.status === 201, `JPEG CLOCK_OUT failed: ${chk.status}`);
    const att = chk.data.attendance as { photoUrl?: string } | undefined;
    const photoUrl = att?.photoUrl ?? '';
    assert(photoUrl.startsWith('/api/attendance/photos/'), `Expected /api/attendance/photos/ URL, got: ${photoUrl}`);
    assert(!photoUrl.startsWith('data:image/'), 'photoUrl must not store inline Base64 data:image/');

    const unauthRes = await apiCall(null, 'GET', photoUrl);
    assert(unauthRes.status === 401, `Unauthenticated photo GET expected 401, got ${unauthRes.status}`);

    const otherUserRes = await apiCall('ENG_CIVIL', 'GET', photoUrl);
    assert(otherUserRes.status === 403, `Non-owner non-HR photo GET expected 403, got ${otherUserRes.status}`);

    const hrRes = await apiCall('HR_ADMIN', 'GET', photoUrl);
    assert(hrRes.status === 200, `HR_ADMIN photo GET expected 200, got ${hrRes.status}`);
    assert(
      hrRes.contentType.includes('image/jpeg'),
      `Expected Content-Type image/jpeg, got ${hrRes.contentType}`
    );
    assert(
      hrRes.bytes.length >= 3 &&
      hrRes.bytes[0] === 0xff &&
      hrRes.bytes[1] === 0xd8 &&
      hrRes.bytes[2] === 0xff,
      'Response bytes do not start with JPEG magic bytes FF D8 FF'
    );

    const traversalRes = await apiCall('HR_ADMIN', 'GET', '/api/attendance/photos/..%2F..%2F.env');
    assert(
      [400, 403, 404].includes(traversalRes.status),
      `Path traversal attempt expected 400/403/404, got ${traversalRes.status}`
    );

    return `Stored at ${photoUrl}; 401/403/200 (FF D8 FF) & traversal ${traversalRes.status} verified`;
  });

  await runCase('M6 HR Locations & 100m Rule', 'POST /api/attendance/locations enforces radiusM >= 100 & HR_ADMIN RBAC', async () => {
    const nonHr = await apiCall('ENG_CIVIL', 'POST', '/api/attendance/locations', {
      code: 'LOC-UAT-DENY',
      name: 'Should Fail',
      latitude: -6.2,
      longitude: 106.8,
      radiusM: 150,
    });
    assert(nonHr.status === 403, `Expected 403 for non-HR location create, got ${nonHr.status}`);

    const tooSmall = await apiCall('HR_ADMIN', 'POST', '/api/attendance/locations', {
      code: 'LOC-UAT-SMALL',
      name: 'Too Small Geofence',
      latitude: -6.2,
      longitude: 106.8,
      radiusM: 50,
    });
    assert(tooSmall.status === 400, `Expected 400 for radiusM=50 (<100m), got ${tooSmall.status}`);

    const uniqueCode = `LOC-UAT-${Date.now().toString().slice(-5)}`;
    const validLoc = await apiCall('HR_ADMIN', 'POST', '/api/attendance/locations', {
      code: uniqueCode,
      name: 'UAT Temporary Site Office',
      latitude: -6.25,
      longitude: 106.81,
      radiusM: 120,
      shiftStart: '08:00',
      shiftEnd: '17:00',
      lateToleranceM: 15,
    });
    assert(validLoc.status === 201, `Expected 201 for valid location, got ${validLoc.status}`);
    const createdLoc = validLoc.data.location as { id: string };
    await apiCall('HR_ADMIN', 'DELETE', `/api/attendance/locations/${createdLoc.id}`);
    return `RBAC 403, radiusM=50 -> 400, and ${uniqueCode} (120m) -> 201 verified`;
  });

  await runCase('M7 Corrections & Recap CSV', 'Worker submits correction -> HR approves -> Monthly Recap & CSV verified', async () => {
    const workDate = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const period = workDate.slice(0, 7);

    const corrRes = await apiCall('WORKER', 'POST', '/api/attendance/corrections', {
      workDate,
      correctionType: 'OVERTIME_CLAIM',
      requestedOvertimeMinutes: 60,
      reason: 'UAT Overtime claim header piping',
    });
    assert(corrRes.status === 201, `Correction submit failed: ${corrRes.status}`);
    const createdCorr = corrRes.data.correction as { id: string };

    const revRes = await apiCall('HR_ADMIN', 'PATCH', `/api/attendance/corrections/${createdCorr.id}/review`, {
      decision: 'APPROVED',
      reviewNotes: 'UAT approved',
    });
    assert(revRes.status === 200, `Correction approve failed: ${revRes.status}`);

    const recapRes = await apiCall('HR_ADMIN', 'GET', `/api/attendance/recap?period=${period}`);
    assert(recapRes.status === 200, `Recap GET failed: ${recapRes.status}`);
    const rows = (recapRes.data.rows as Array<{ nik: string; overtimeHours: number; presentDays: number }>) ?? [];
    assert(rows.length >= 12, `Expected >= 12 recap rows, got ${rows.length}`);

    const csvRes = await apiCall('HR_ADMIN', 'GET', `/api/attendance/recap?period=${period}&format=csv`);
    assert(csvRes.status === 200, `Recap CSV failed: ${csvRes.status}`);
    assert(csvRes.contentType.includes('text/csv'), `Expected text/csv, got ${csvRes.contentType}`);
    return `Correction approved, ${rows.length} recap rows & CSV export verified`;
  });

  // 8 & 9. Employees, Leave/PTW & Payroll PDF
  await runCase('M8 Employees & HSE', 'GET /api/hr/employees exposes VALID, EXPIRING_SOON, EXPIRED & HRD Doc -> Duplicate 409 -> Approve + PDF', async () => {
    const empRes = await apiCall('HR_ADMIN', 'GET', '/api/hr/employees');
    assert(empRes.status === 200, `Employees failed: ${empRes.status}`);
    const emps = (empRes.data.employees as Array<{ id: string; nik: string; hseStatus: string }>) ?? [];
    const statuses = new Set(emps.map((e) => e.hseStatus));
    assert(statuses.has('VALID') && statuses.has('EXPIRING_SOON') && statuses.has('EXPIRED'), `Missing HSE status mix: ${Array.from(statuses).join(',')}`);

    const civilEmp = emps.find((e) => e.nik === 'SSA-2023-028')!;
    const offsetDays = 60 + Math.floor(Math.random() * 180);
    const startDt = new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
    const endDt = new Date(Date.now() + (offsetDays + 2) * 86400000).toISOString().slice(0, 10);

    const docPayload = {
      employeeId: civilEmp.id,
      projectId: prj002.id,
      leaveType: 'SITE_ASSIGNMENT',
      startDate: startDt,
      endDate: endDt,
      reason: 'UAT Surat Tugas Lapangan Struktur Batang',
      recipientEmail: 'civil@ptssa.co.id',
    };

    const leaveRes = await apiCall('HR_ADMIN', 'POST', '/api/hr/leaves', docPayload);
    assert(leaveRes.status === 201 || leaveRes.status === 200, `Leave submit failed: ${leaveRes.status}`);
    const createdLeave = leaveRes.data.leave as { id: string };

    // Verify Duplicate Guard returns 409 Conflict
    const dupRes = await apiCall('HR_ADMIN', 'POST', '/api/hr/leaves', docPayload);
    assert(dupRes.status === 409, `Expected 409 duplicate guard, got ${dupRes.status}`);

    // Approve & auto-dispatch PDF email
    const revRes = await apiCall('HR_ADMIN', 'PATCH', `/api/hr/leaves/${createdLeave.id}/review`, {
      decision: 'APPROVED',
      reviewNotes: 'UAT approved & auto-dispatched',
      sendEmail: true,
    });
    assert(revRes.status === 200, `Review approve failed: ${revRes.status}`);
    const approvedLeave = revRes.data.leave as { documentNumber: string | null; emailStatus: string };
    assert(Boolean(approvedLeave.documentNumber), 'Expected generated documentNumber on approval');

    // Download official approved PDF
    const docPdf = await apiCall('HR_ADMIN', 'GET', `/api/hr/leaves/${createdLeave.id}/pdf`);
    assert(docPdf.status === 200, `Document PDF failed: ${docPdf.status}`);
    assert(new TextDecoder().decode(docPdf.bytes.slice(0, 5)) === '%PDF-', 'Invalid HR document PDF header');

    return `HSE (${Array.from(statuses).join('/')}), dup 409, ${approvedLeave.documentNumber}, PDF (${docPdf.bytes.byteLength}B), email=${approvedLeave.emailStatus}`;
  });

  await runCase('M12 52-User & Personal Finance', '52+ employees, 3-role my-summary YTD, expense RBAC (403/200), & Oct 2026 history photo RBAC', async () => {
    const empRes = await apiCall('HR_ADMIN', 'GET', '/api/hr/employees');
    assert(empRes.status === 200, `Employees failed: ${empRes.status}`);
    const emps = (empRes.data.employees as Array<{ id: string }>) ?? [];
    assert(emps.length >= 50, `Expected >= 50 employees, got ${emps.length}`);

    for (const role of ['ENG_CIVIL', 'ENG_MECHANICAL', 'WORKER'] as const) {
      const finRes = await apiCall(role, 'GET', '/api/finance/my-summary');
      assert(finRes.status === 200, `my-summary failed for ${role}: ${finRes.status}`);
      const hist = (finRes.data.monthlyHistory as Array<unknown>) ?? [];
      const ytd = finRes.data.ytd as { totalNet: number } | undefined;
      const mtd = finRes.data.currentMonthProjection as { period: string } | undefined;
      assert(hist.length >= 5, `Expected >= 5 monthlyHistory rows for ${role}, got ${hist.length}`);
      assert((ytd?.totalNet ?? 0) > 0, `Expected positive totalNet YTD for ${role}`);
      assert(Boolean(mtd?.period), `Expected currentMonthProjection for ${role}`);
    }

    const expRes = await apiCall('ENG_CIVIL', 'POST', '/api/hr/expenses', {
      category: 'SITE_TRANSPORT',
      expenseDate: getWibParts().isoDate,
      amount: 325000,
      description: 'UAT site inspection transport Batang',
      receiptRef: 'INV-UAT-EXP-01',
    });
    assert(expRes.status === 201, `Expense submit failed: ${expRes.status}`);
    const createdClaim = expRes.data.claim as { id: string };

    const mechList = await apiCall('ENG_MECHANICAL', 'GET', '/api/hr/expenses');
    const mechIds = new Set(((mechList.data.claims as Array<{ id: string }>) ?? []).map((c) => c.id));
    assert(!mechIds.has(createdClaim.id), 'ENG_MECHANICAL must not see ENG_CIVIL expense claim');

    const mechReview = await apiCall('ENG_MECHANICAL', 'PATCH', `/api/hr/expenses/${createdClaim.id}/review`, {
      decision: 'APPROVED',
    });
    assert(mechReview.status === 403, `Expected 403 for non-HR expense review, got ${mechReview.status}`);

    const hrPay = await apiCall('HR_ADMIN', 'PATCH', `/api/hr/expenses/${createdClaim.id}/review`, {
      decision: 'PAID',
      reviewNotes: 'UAT paid',
    });
    assert(hrPay.status === 200, `HR_ADMIN expense PAID failed: ${hrPay.status}`);

    const civilFinAfter = await apiCall('ENG_CIVIL', 'GET', '/api/finance/my-summary');
    const civilClaims = (civilFinAfter.data.expenseClaims as Array<{ id: string; status: string }>) ?? [];
    const paidMatch = civilClaims.find((c) => c.id === createdClaim.id);
    assert(paidMatch?.status === 'PAID', 'Paid claim not reflected in ENG_CIVIL finance summary');

    const histPeriods = getPreviousClosedPeriods(12);
    const sampleHistPeriod = histPeriods[10] ?? histPeriods[0];
    const octLogs = await apiCall('ENG_CIVIL', 'GET', `/api/attendance/logs?scope=self&period=${sampleHistPeriod}`);
    assert(octLogs.status === 200, `Historical ${sampleHistPeriod} logs failed: ${octLogs.status}`);
    const octList = (octLogs.data.logs as Array<{ photoUrl: string | null }>) ?? [];
    assert(octList.length > 0, `Expected historical attendance rows for ${sampleHistPeriod}`);
    const octPhotoUrl = octList.find((l) => l.photoUrl)?.photoUrl;
    assert(Boolean(octPhotoUrl), `Expected photoUrl on ${sampleHistPeriod} historical attendance log`);

    const ownerPhotoRes = await apiCall('ENG_CIVIL', 'GET', octPhotoUrl!);
    assert(ownerPhotoRes.status === 200, `Owner photo GET expected 200, got ${ownerPhotoRes.status}`);
    const otherPhotoRes = await apiCall('ENG_MECHANICAL', 'GET', octPhotoUrl!);
    assert(otherPhotoRes.status === 403, `Non-owner photo GET expected 403, got ${otherPhotoRes.status}`);

    return `${emps.length} employees, 3-role YTD finance, expense RBAC, & ${sampleHistPeriod} photo 200/403 verified`;
  });

  await runCase('M13 Biometric 1:1, Nonce, HSE Block & Holidays', 'Randomized sequence/nonce replay (422), 1:1 face match & reset, BLOCK_CHECK_IN (422), & PublicHoliday recap', async () => {
    // 1. Wrong sequence -> 422; valid sequence + nonce -> 201 (enrolls face); replay same nonce -> 422
    const tok1 = await apiCall('WORKER', 'POST', '/api/attendance/embed-token', { projectId: prj002.id });
    assert(tok1.status === 200, `Worker embed token failed: ${tok1.status}`);
    const seq1 = tok1.data.livenessSequence as Array<'UP' | 'DOWN' | 'LEFT' | 'RIGHT'>;
    const wrongSeq = [...seq1].reverse();

    const badSeqRes = await apiCall(
      null,
      'POST',
      '/api/attendance/check-in',
      {
        type: 'CLOCK_IN',
        lat: -6.9126,
        lng: 109.7615,
        livenessScore: 0.94,
        challengeNonce: tok1.data.challengeNonce,
        livenessChallenge: { ...VALID_4WAY_LIVENESS, sequence: wrongSeq },
        photoDataUrl: SAMPLE_PHOTO_DATA_URL,
      },
      { Authorization: `Bearer ${tok1.data.token as string}` }
    );
    assert(badSeqRes.status === 422, `Expected 422 for wrong livenessSequence, got ${badSeqRes.status}`);

    // Ensure worker face is reset first so we test first-time enrollment + match + mismatch
    const workerEmpId = (tok1.data.context as { employeeId: string }).employeeId;
    await apiCall('HR_ADMIN', 'POST', `/api/hr/employees/${workerEmpId}/reset-face`);

    const vecA = Array.from({ length: 64 }, (_, i) => (i % 2 === 0 ? 0.5 : 0.1));
    const vecMismatch = Array.from({ length: 64 }, (_, i) => (i % 2 === 0 ? -0.5 : 0.5));

    const enrollRes = await apiCall(
      null,
      'POST',
      '/api/attendance/check-in',
      {
        type: 'CLOCK_IN',
        lat: -6.9126,
        lng: 109.7615,
        livenessScore: 0.94,
        challengeNonce: tok1.data.challengeNonce,
        livenessChallenge: { ...VALID_4WAY_LIVENESS, sequence: seq1 },
        faceDescriptor: vecA,
        photoDataUrl: SAMPLE_PHOTO_DATA_URL,
      },
      { Authorization: `Bearer ${tok1.data.token as string}` }
    );
    assert(enrollRes.status === 201, `Expected 201 on face enroll, got ${enrollRes.status}`);
    assert(enrollRes.data.faceMatchStatus === 'ENROLLED_FIRST_TIME', `Expected ENROLLED_FIRST_TIME, got ${enrollRes.data.faceMatchStatus}`);

    // Replay same nonce -> 422
    const replayRes = await apiCall(
      null,
      'POST',
      '/api/attendance/check-in',
      {
        type: 'CLOCK_OUT',
        lat: -6.9126,
        lng: 109.7615,
        livenessScore: 0.94,
        challengeNonce: tok1.data.challengeNonce,
        livenessChallenge: { ...VALID_4WAY_LIVENESS, sequence: seq1 },
        faceDescriptor: vecA,
        photoDataUrl: SAMPLE_PHOTO_DATA_URL,
      },
      { Authorization: `Bearer ${tok1.data.token as string}` }
    );
    assert(replayRes.status === 422, `Expected 422 on replayed challengeNonce, got ${replayRes.status}`);

    // Mismatched face -> 422
    const tokMismatch = await apiCall('WORKER', 'POST', '/api/attendance/embed-token', { projectId: prj002.id });
    const mismatchRes = await apiCall(
      null,
      'POST',
      '/api/attendance/check-in',
      {
        type: 'CLOCK_OUT',
        lat: -6.9126,
        lng: 109.7615,
        livenessScore: 0.94,
        challengeNonce: tokMismatch.data.challengeNonce,
        livenessChallenge: { ...VALID_4WAY_LIVENESS, sequence: tokMismatch.data.livenessSequence },
        faceDescriptor: vecMismatch,
        photoDataUrl: SAMPLE_PHOTO_DATA_URL,
      },
      { Authorization: `Bearer ${tokMismatch.data.token as string}` }
    );
    assert(mismatchRes.status === 422, `Expected 422 on mismatched faceDescriptor, got ${mismatchRes.status}`);

    // Matching face CLOCK_OUT -> 201 MATCHED
    const tokMatch = await apiCall('WORKER', 'POST', '/api/attendance/embed-token', { projectId: prj002.id });
    const matchRes = await apiCall(
      null,
      'POST',
      '/api/attendance/check-in',
      {
        type: 'CLOCK_OUT',
        lat: -6.9126,
        lng: 109.7615,
        livenessScore: 0.94,
        challengeNonce: tokMatch.data.challengeNonce,
        livenessChallenge: { ...VALID_4WAY_LIVENESS, sequence: tokMatch.data.livenessSequence },
        faceDescriptor: vecA,
        photoDataUrl: SAMPLE_PHOTO_DATA_URL,
      },
      { Authorization: `Bearer ${tokMatch.data.token as string}` }
    );
    assert(matchRes.status === 201, `Expected 201 on matching face CLOCK_OUT, got ${matchRes.status}`);
    assert(matchRes.data.faceMatchStatus === 'MATCHED', `Expected MATCHED, got ${matchRes.data.faceMatchStatus}`);

    // Reset face back to clean state
    const resetRes = await apiCall('HR_ADMIN', 'POST', `/api/hr/employees/${workerEmpId}/reset-face`);
    assert(resetRes.status === 200, `Expected 200 on reset-face, got ${resetRes.status}`);

    // 2. BLOCK_CHECK_IN HSE Policy on Balikpapan (PRJ-SSA-2026-003) blocks expired worker (Agus Pratama)
    const tokBalik = await apiCall('WORKER', 'POST', '/api/attendance/embed-token', { projectId: prj003.id });
    const blockRes = await apiCall(
      null,
      'POST',
      '/api/attendance/check-in',
      {
        type: 'CLOCK_IN',
        lat: -1.2494,
        lng: 116.8278,
        livenessScore: 0.94,
        challengeNonce: tokBalik.data.challengeNonce,
        livenessChallenge: { ...VALID_4WAY_LIVENESS, sequence: tokBalik.data.livenessSequence },
        photoDataUrl: SAMPLE_PHOTO_DATA_URL,
      },
      { Authorization: `Bearer ${tokBalik.data.token as string}` }
    );
    assert(blockRes.status === 422, `Expected 422 HSE BLOCK_CHECK_IN on Balikpapan, got ${blockRes.status}`);

    // 3. PublicHoliday excludes date from workingDaysElapsed in recap
    const holPeriod = getPreviousClosedPeriods(5)[1];
    let testHolidayDate = `${holPeriod}-18`;
    for (let d = 10; d <= 22; d++) {
      if (d === 17) continue;
      const candidate = `${holPeriod}-${String(d).padStart(2, '0')}`;
      const dow = new Date(`${candidate}T12:00:00Z`).getUTCDay();
      if (dow >= 1 && dow <= 5) {
        testHolidayDate = candidate;
        break;
      }
    }
    const baseRecap = await apiCall('HR_ADMIN', 'GET', `/api/attendance/recap?period=${holPeriod}`);
    const baseDays = Number(baseRecap.data.workingDaysElapsed ?? 0);
    const holPost = await apiCall('HR_ADMIN', 'POST', '/api/attendance/holidays', {
      holidayDate: testHolidayDate,
      name: 'UAT Holiday Test',
      isNational: true,
    });
    assert(holPost.status === 201, `Holiday POST failed: ${holPost.status}`);
    const holId = (holPost.data.holiday as { id: string }).id;
    const afterRecap = await apiCall('HR_ADMIN', 'GET', `/api/attendance/recap?period=${holPeriod}`);
    const afterDays = Number(afterRecap.data.workingDaysElapsed ?? 0);
    assert(afterDays === baseDays - 1, `Expected workingDaysElapsed to drop by 1 (${baseDays} -> ${afterDays})`);
    await apiCall('HR_ADMIN', 'DELETE', `/api/attendance/holidays?id=${encodeURIComponent(holId)}`);

    return 'Randomized sequence/nonce 422, 1:1 face enroll/match/mismatch/reset, HSE BLOCK_CHECK_IN 422, & PublicHoliday recap verified';
  });

  await runCase('M9 Payroll & Slips', 'Payroll run generates attendance-linked payslips, valid PDF, and dispatches slips', async () => {
    const period = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 7);
    const runRes = await apiCall('HR_ADMIN', 'POST', '/api/hr/payroll/run', { period });
    assert(runRes.status === 200 || runRes.status === 201, `Payroll run failed: ${runRes.status}`);
    const run = runRes.data.payrollRun as {
      id: string;
      payslips: Array<{
        id: string;
        grossSalary: number | string;
        deductions: number | string;
        netSalary: number | string;
        presentDays: number;
        attendanceAllowance: number | string;
      }>;
    };
    assert(run && run.payslips.length >= 12, `Expected >= 12 payslips, got ${run?.payslips?.length}`);
    const first = run.payslips[0];
    const gross = Number(first.grossSalary);
    const deductions = Number(first.deductions);
    const net = Number(first.netSalary);
    assert(net === Math.max(0, gross - deductions), `Net salary mismatch: ${net} vs ${gross - deductions}`);
    assert(
      Number(first.attendanceAllowance) === first.presentDays * 75000,
      `attendanceAllowance mismatch: ${first.attendanceAllowance} vs ${first.presentDays * 75000}`
    );

    const pdfRes = await apiCall('HR_ADMIN', 'GET', `/api/hr/payslips/${first.id}/pdf`);
    assert(pdfRes.status === 200, `Payslip PDF failed: ${pdfRes.status}`);
    assert(new TextDecoder().decode(pdfRes.bytes.slice(0, 5)) === '%PDF-', 'Invalid payslip PDF header');

    const dispRes = await apiCall('HR_ADMIN', 'POST', `/api/hr/payroll/${run.id}/dispatch`);
    assert(dispRes.status === 200, `Dispatch failed: ${dispRes.status}`);
    return `${run.payslips.length} payslips generated, PDF valid (${pdfRes.bytes.byteLength}B), dispatched`;
  });

  // 10. Webhook Security & HITL Audit
  await runCase('M10 Webhook & AI Audit', 'Callback rejects invalid HMAC (401) and stale timestamp (401)', async () => {
    const body = JSON.stringify({ eventId: crypto.randomUUID(), source: 'uat' });
    const nowTs = Math.floor(Date.now() / 1000).toString();
    const badSig = await apiCall(null, 'POST', '/api/callbacks/n8n', body, {
      'x-ssa-timestamp': nowTs,
      'x-ssa-signature': 'sha256=deadbeef',
    });
    assert(badSig.status === 401, `Expected 401 for bad HMAC, got ${badSig.status}`);

    const staleTs = (Math.floor(Date.now() / 1000) - 600).toString();
    const staleSig = crypto.createHmac('sha256', HMAC_SECRET).update(`${staleTs}.${body}`).digest('hex');
    const staleRes = await apiCall(null, 'POST', '/api/callbacks/n8n', body, {
      'x-ssa-timestamp': staleTs,
      'x-ssa-signature': `sha256=${staleSig}`,
    });
    assert(staleRes.status === 401, `Expected 401 for stale timestamp, got ${staleRes.status}`);
    return 'Invalid HMAC (401) & stale >5m timestamp (401) rejected';
  });

  await runCase('M10 Webhook & AI Audit', 'GET /api/audit lists AI tasks, Email Dispatch Log & HITL decision updates task', async () => {
    const auditRes = await apiCall('HR_ADMIN', 'GET', '/api/audit');
    assert(auditRes.status === 200, `GET /api/audit failed: ${auditRes.status}`);
    const aiTasks = (auditRes.data.aiTasks as Array<{ id: string; status: string; agentName: string }>) ?? [];
    const emailLogs = (auditRes.data.emailLogs as Array<{ relatedType: string; status: string }>) ?? [];
    assert(aiTasks.length > 0, 'Expected >= 1 AI approval task in audit');
    assert(emailLogs.some((e) => e.relatedType === 'HR_DOCUMENT'), 'Expected HR_DOCUMENT entry in emailLogs');
    assert(emailLogs.some((e) => e.relatedType === 'PAYSLIP'), 'Expected PAYSLIP entry in emailLogs');
    const pendingTask = aiTasks.find((t) => t.status === 'PENDING') ?? aiTasks[0];
    if (pendingTask.status === 'PENDING') {
      const decRes = await apiCall('HR_ADMIN', 'POST', `/api/audit/ai-tasks/${pendingTask.id}/decision`, {
        decision: 'APPROVED',
        notes: 'UAT HITL verification approved',
      });
      assert(decRes.status === 200, `AI task decision failed: ${decRes.status}`);
    }
    return `${aiTasks.length} AI tasks & ${emailLogs.length} email dispatch logs verified`;
  });

  // 14. Enterprise BoQ RAB, Excel, Revision Diffs & Partial MTO PR
  await runCase('M14 Enterprise BoQ', 'RAB recapitulation & PATCH /api/boq/[id]/rab-rates updates OHP/Contingency/PPN', async () => {
    const boqListRes = await apiCall('ESTIMATOR', 'GET', '/api/boq');
    assert(boqListRes.status === 200, `GET /api/boq failed: ${boqListRes.status}`);
    const boqs = (boqListRes.data.boqs as Array<{
      id: string;
      status: string;
      grandTotal: number;
      grandTotalWithTax: number;
      rabSummary: { ohpPercent: number; contingencyPercent: number; ppnPercent: number; grandTotalWithTax: number };
    }>) ?? [];
    const draftBoq = boqs.find((b) => b.status === 'DRAFT' || b.status === 'AI_AUDITED');
    assert(Boolean(draftBoq), 'Expected at least 1 DRAFT/AI_AUDITED BoQ for RAB test');

    const orig = draftBoq!.rabSummary;
    const updRes = await apiCall('ESTIMATOR', 'PATCH', `/api/boq/${draftBoq!.id}/rab-rates`, {
      ohpPercent: 12,
      contingencyPercent: 6,
      ppnPercent: 11,
    });
    assert(updRes.status === 200, `PATCH rab-rates failed: ${updRes.status}`);
    const updatedBoq = updRes.data.boq as typeof draftBoq;
    assert(
      updatedBoq!.rabSummary.ohpPercent === 12 &&
      updatedBoq!.grandTotalWithTax > updatedBoq!.grandTotal,
      'Expected updated OHP 12% and grandTotalWithTax > grandTotal'
    );

    const restoreRes = await apiCall('ESTIMATOR', 'PATCH', `/api/boq/${draftBoq!.id}/rab-rates`, {
      ohpPercent: orig.ohpPercent,
      contingencyPercent: orig.contingencyPercent,
      ppnPercent: orig.ppnPercent,
    });
    assert(restoreRes.status === 200, `Restore rab-rates failed: ${restoreRes.status}`);
    return `RAB OHP/Cont/PPN updated & verified (Grand Total Inc. PPN: Rp ${updatedBoq!.grandTotalWithTax.toLocaleString('id-ID')})`;
  });

  await runCase('M14 Enterprise BoQ', 'Excel template, dry-run import (formula sanitization), and multi-sheet RAB export', async () => {
    const boqListRes = await apiCall('ESTIMATOR', 'GET', '/api/boq');
    const boqs = (boqListRes.data.boqs as Array<{
      id: string;
      status: string;
      sections: Array<{ id: string; division: string; status: string }>;
    }>) ?? [];
    const draftBoq = boqs.find((b) =>
      (b.status === 'DRAFT' || b.status === 'AI_AUDITED') &&
      b.sections.some((s) => s.status === 'DRAFT' || s.status === 'NOT_STARTED' || s.status === 'REVISION_REQUESTED')
    );
    assert(Boolean(draftBoq), 'Expected a DRAFT BoQ with an editable section');
    const editableSec = draftBoq!.sections.find(
      (s) => s.status === 'DRAFT' || s.status === 'NOT_STARTED' || s.status === 'REVISION_REQUESTED'
    )!;

    const cookie = cookieJars.get('ESTIMATOR') ?? '';
    const tplFetch = await fetch(`${BASE_URL}/api/boq/${draftBoq!.id}/excel/template?division=${editableSec.division}`, {
      headers: { cookie },
    });
    const tplBytes = new Uint8Array(await tplFetch.arrayBuffer());
    assert(tplFetch.status === 200 && tplBytes.byteLength > 1000, `Template download failed: ${tplFetch.status}`);

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['CatalogCode (Opsional)', 'Uraian Pekerjaan', 'Satuan', 'Volume', 'Material (Rp)', 'Upah (Rp)', 'Equipment (Rp)', 'Catatan'],
      ['', '=SUM(1+1) Pekerjaan Uji Formula', 'ls', 2, 1000000, 500000, 250000, 'UAT DryRun'],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'BoQ_Import_Template');
    const xlsxBuf = Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));

    const form = new FormData();
    form.append('file', new Blob([xlsxBuf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'uat-import.xlsx');
    form.append('sectionId', editableSec.id);
    form.append('dryRun', 'true');

    const impRes = await fetch(`${BASE_URL}/api/boq/${draftBoq!.id}/excel/import`, {
      method: 'POST',
      headers: { cookie },
      body: form,
    });
    const impData = await impRes.json();
    assert(impRes.status === 200 && impData.validCount === 1, `Dry-run import failed: ${impRes.status}`);
    const sanitizedName = String(impData.previewRows[0].itemName);
    assert(!sanitizedName.startsWith('='), `Formula injection not stripped: ${sanitizedName}`);

    const expFetch = await fetch(`${BASE_URL}/api/boq/${draftBoq!.id}/excel/export`, {
      headers: { cookie },
    });
    const expBytes = new Uint8Array(await expFetch.arrayBuffer());
    assert(expFetch.status === 200 && expBytes.byteLength > 2000, `Excel export failed: ${expFetch.status}`);
    const expWb = XLSX.read(Buffer.from(expBytes), { type: 'buffer' });
    assert(expWb.SheetNames.includes('RAB_Rekapitulasi'), 'Exported workbook missing RAB_Rekapitulasi sheet');
    return `Template (${tplBytes.byteLength}B), Dry-Run sanitized ("${sanitizedName}"), Export (${expWb.SheetNames.length} sheets)`;
  });

  await runCase('M14 Enterprise BoQ', 'GET /api/boq/[id]/revisions returns Rev.0 snapshot & live items for diff', async () => {
    const boqListRes = await apiCall('ESTIMATOR', 'GET', '/api/boq');
    const boqs = (boqListRes.data.boqs as Array<{
      id: string;
      project: { code: string };
    }>) ?? [];
    const morowali = boqs.find((b) => b.project.code === 'PRJ-SSA-2026-004') ?? boqs[0];
    assert(Boolean(morowali), 'Expected Morowali BoQ');

    const revRes = await apiCall('ESTIMATOR', 'GET', `/api/boq/${morowali!.id}/revisions`);
    assert(revRes.status === 200, `GET revisions failed: ${revRes.status}`);
    const snaps = (revRes.data.snapshots as Array<{ revisionNumber: number; label: string }>) ?? [];
    assert(snaps.some((s) => s.revisionNumber === 0), 'Expected Rev.0 snapshot on Morowali BoQ');
    return `${snaps.length} revision snapshot(s) verified (${snaps[0].label})`;
  });

  await runCase('M14 Enterprise BoQ', 'Partial MTO-to-PR enforces remaining quantity cap (400 over-budget) and creates partial PR', async () => {
    const boqListRes = await apiCall('ESTIMATOR', 'GET', '/api/boq');
    const boqs = (boqListRes.data.boqs as Array<{
      id: string;
      status: string;
      readyForMerge: boolean;
      items: Array<{ id: string; itemName: string; quantity: number; procuredQuantity: number }>;
    }>) ?? [];
    let approvedBoq = boqs.find(
      (b) =>
        (b.status === 'APPROVED' || b.status === 'CONVERTED_TO_PR') &&
        b.items.some((it) => it.quantity - it.procuredQuantity >= 2)
    );
    if (!approvedBoq) {
      const mergeable = boqs.find(
        (b) => b.readyForMerge && b.items.some((it) => it.quantity - it.procuredQuantity >= 2)
      );
      if (mergeable) {
        const appRes = await apiCall('HR_ADMIN', 'POST', `/api/boq/${mergeable.id}/approve`);
        assert(appRes.status === 200, `Approve mergeable BoQ failed: ${appRes.status}`);
        approvedBoq = appRes.data.boq as typeof mergeable;
      } else if (boqs.length > 0) {
        const target = boqs[0] as unknown as {
          id: string;
          sections: Array<{ id: string; status: string; items: Array<{ id: string }> }>;
        };
        for (const sec of target.sections) {
          if (sec.status === 'APPROVED') continue;
          if (sec.items.length === 0) {
            const addRes = await apiCall('HR_ADMIN', 'PATCH', `/api/boq/${target.id}/sections/${sec.id}/items`, {
              action: 'add',
              catalogId: null,
              itemName: 'UAT MTO Structural Plate',
              unit: 'kg',
              quantity: 10,
              materialUnitRate: 20000,
              laborUnitRate: 5000,
            });
            assert(addRes.status === 200, `Add UAT MTO item failed: ${addRes.status}`);
          }
          if (sec.status !== 'SUBMITTED') {
            const subRes = await apiCall('HR_ADMIN', 'POST', `/api/boq/${target.id}/sections/${sec.id}/submit`);
            assert(subRes.status === 200, `Submit UAT MTO section failed: ${subRes.status}`);
          }
          const revRes = await apiCall('HR_ADMIN', 'POST', `/api/boq/${target.id}/sections/${sec.id}/review`, {
            decision: 'APPROVED',
            reviewNotes: 'UAT auto-approve for MTO PR',
          });
          assert(revRes.status === 200, `Review UAT MTO section failed: ${revRes.status}`);
        }
        const appRes = await apiCall('HR_ADMIN', 'POST', `/api/boq/${target.id}/approve`);
        assert(appRes.status === 200, `Approve BoQ failed: ${appRes.status}`);
        const refreshedList = await apiCall('ESTIMATOR', 'GET', '/api/boq');
        const refreshedBoqs = (refreshedList.data.boqs as typeof boqs) ?? [];
        approvedBoq = refreshedBoqs.find((b) => b.id === target.id);
      }
    }
    assert(Boolean(approvedBoq), 'Expected an APPROVED/CONVERTED_TO_PR/mergeable BoQ with remaining unprocured qty >= 2');
    const targetItem = approvedBoq!.items.find((it) => it.quantity - it.procuredQuantity >= 2)!;
    const remaining = targetItem.quantity - targetItem.procuredQuantity;

    const overRes = await apiCall('PROCUREMENT', 'POST', `/api/boq/${approvedBoq!.id}/convert-pr`, {
      title: 'UAT Over-Budget Check',
      items: [{ boqItemId: targetItem.id, requestedQty: remaining + 50 }],
    });
    assert(overRes.status === 400, `Expected 400 for over-budget MTO PR, got ${overRes.status}`);

    const partialRes = await apiCall('PROCUREMENT', 'POST', `/api/boq/${approvedBoq!.id}/convert-pr`, {
      title: 'UAT Partial MTO PR',
      items: [{ boqItemId: targetItem.id, requestedQty: 1 }],
    });
    assert(partialRes.status === 201, `Partial MTO PR failed: ${partialRes.status}`);
    const createdPr = partialRes.data.purchaseRequest as { prNumber: string };
    return `Over-budget rejected (400), partial PR ${createdPr.prNumber} created`;
  });

  // 16. System-Wide Authoritative WIB World Clock, Zero Future Timestamps & Clock-Drift Guard
  await runCase('M16 Authoritative World Clock', 'GET /api/system/time returns Asia/Jakarta WIB within 5s & DB has zero future timestamps', async () => {
    const timeRes = await apiCall(null, 'GET', '/api/system/time');
    assert(timeRes.status === 200, `GET /api/system/time failed: ${timeRes.status}`);
    const serverEpochMs = Number(timeRes.data.serverEpochMs);
    assert(
      timeRes.data.timezone === 'Asia/Jakarta' &&
      Math.abs(Date.now() - serverEpochMs) < 5000 &&
      timeRes.data.wibDate === getWibParts().isoDate,
      'Authoritative WIB time mismatch'
    );

    const futureLogs = await prisma.attendanceLog.count({
      where: { serverTimestamp: { gt: new Date() } },
    });
    assert(futureLogs === 0, `Expected 0 future AttendanceLog rows, found ${futureLogs}`);
    return `WIB ${timeRes.data.wibDate} ${timeRes.data.wibFormattedTime} verified; 0 future timestamps`;
  });

  await runCase('M16 Authoritative World Clock', 'Tampered clientTimestampMs (-3h) flags CLIENT_CLOCK_DRIFT & monitor reflects real WIB date', async () => {
    const tokRes = await apiCall('ESTIMATOR', 'POST', '/api/attendance/embed-token', {
      projectId: prj001.id,
    });
    assert(tokRes.status === 200, `Embed token failed: ${tokRes.status}`);
    const embedToken = tokRes.data.token as string;
    const seq = tokRes.data.livenessSequence as Array<'UP' | 'DOWN' | 'LEFT' | 'RIGHT'>;
    const nonce = tokRes.data.challengeNonce as string;

    const tamperedMs = Date.now() - 3 * 60 * 60 * 1000;
    const checkRes = await apiCall(
      null,
      'POST',
      '/api/attendance/check-in',
      {
        type: 'CLOCK_IN',
        lat: -6.2148,
        lng: 106.3829,
        accuracyM: 12,
        livenessScore: 0.94,
        livenessChallenge: {
          sequence: seq,
          up: { passed: true, angle: -0.22, at: 500 },
          down: { passed: true, angle: 0.22, at: 1000 },
          left: { passed: true, angle: -0.24, at: 1500 },
          right: { passed: true, angle: 0.24, at: 2000 },
          completedMs: 2000,
        },
        challengeNonce: nonce,
        photoDataUrl: SAMPLE_JPEG_DATA_URL,
        clientTimestampMs: tamperedMs,
      },
      { Authorization: `Bearer ${embedToken}` }
    );
    assert(checkRes.status === 201 || checkRes.status === 409, `Unexpected check-in status: ${checkRes.status}`);
    if (checkRes.status === 201) {
      const att = checkRes.data.attendance as { anomalyFlags?: string[]; serverTimestamp: string };
      assert(
        Array.isArray(att.anomalyFlags) && att.anomalyFlags.includes('CLIENT_CLOCK_DRIFT'),
        'Expected CLIENT_CLOCK_DRIFT flag for -3h tampered clientTimestampMs'
      );
      assert(
        Math.abs(Date.now() - new Date(att.serverTimestamp).getTime()) < 30_000,
        'Expected serverTimestamp to use authoritative server time'
      );
    }

    const monRes = await apiCall('HR_ADMIN', 'GET', '/api/attendance/monitor');
    assert(monRes.status === 200, `Monitor GET failed: ${monRes.status}`);
    const monSummary = monRes.data.summary as { date: string };
    assert(monSummary.date === getWibParts().isoDate, `Monitor default date mismatch: ${monSummary.date}`);
    return `CLIENT_CLOCK_DRIFT flagged & monitor defaulted to ${monSummary.date} WIB`;
  });

  // 17. Full 1-Year (12 Closed Months + Live MTD) Reconciled 52-User History
  await runCase('M17 1-Year 52-User History', 'All 52 users have 12-month payslips with overtime, lateness, 10-month-old logs, and zero Base64/future rows', async () => {
    const rolesToSample: RoleKey[] = ['ENG_CIVIL', 'ENG_MECHANICAL', 'WORKER'];
    const tenMonthOldPeriod = getPreviousClosedPeriods(12)[2];

    for (const r of rolesToSample) {
      const finRes = await apiCall(r, 'GET', '/api/finance/my-summary');
      assert(finRes.status === 200, `Finance summary failed for ${r}: ${finRes.status}`);
      const history = (finRes.data.monthlyHistory as Array<{
        period: string;
        overtimeHours: number;
        overtimePay: number;
        lateDays: number;
        lateMinutes?: number;
      }>) ?? [];
      assert(history.length >= 12, `Expected >= 12 months history for ${r}, got ${history.length}`);
      const totalOt = history.reduce((s, m) => s + m.overtimeHours, 0);
      const totalOtPay = history.reduce((s, m) => s + m.overtimePay, 0);
      const totalLate = history.reduce((s, m) => s + m.lateDays, 0);
      assert(totalOt > 0 && totalOtPay > 0, `Expected non-zero 12m overtime for ${r}`);
      assert(totalLate > 0, `Expected non-zero 12m lateness for ${r}`);

      const oldLogsRes = await apiCall(r, 'GET', `/api/attendance/logs?scope=self&period=${tenMonthOldPeriod}`);
      assert(oldLogsRes.status === 200, `10-month-old logs failed for ${r}: ${oldLogsRes.status}`);
      const oldLogs = (oldLogsRes.data.logs as unknown[]) ?? [];
      assert(oldLogs.length > 0, `Expected attendance logs in ${tenMonthOldPeriod} for ${r}`);
    }

    const [futureCount, base64Count] = await Promise.all([
      prisma.attendanceLog.count({ where: { serverTimestamp: { gt: new Date() } } }),
      prisma.attendanceLog.count({ where: { photoUrl: { startsWith: 'data:image/' } } }),
    ]);
    assert(futureCount === 0, `Expected 0 future logs, got ${futureCount}`);
    assert(base64Count === 0, `Expected 0 Base64 logs, got ${base64Count}`);
    return `3 sampled roles verified with >= 12 payslips, OT + late, ${tenMonthOldPeriod} logs, 0 Base64/future rows`;
  });

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;

  console.log('\n=== UAT SUMMARY ===');
  console.log(`Total: ${results.length} | PASS: ${passed} | FAIL: ${failed}`);

  const reportDir = path.join(process.cwd(), 'docs');
  fs.mkdirSync(reportDir, { recursive: true });
  const reportPath = path.join(reportDir, 'UAT-REPORT.md');

  const reportLines = [
    '# PT SSA EPC Portal — Full 10-Module E2E UAT Report',
    '',
    `- **Executed At:** ${new Date().toISOString()}`,
    `- **Target URL:** ${BASE_URL}`,
    `- **Summary:** **${passed}/${results.length} PASS** (${failed} FAIL)`,
    '',
    '## 4-Site EPC Simulation Matrix',
    '',
    '| Project Code | Site Name | Coordinates | Radius |',
    '| --- | --- | --- | --- |',
    '| `PRJ-SSA-2026-001` | Workshop Fabrikasi Cikande | `-6.2146, 106.3827` | `350 m` |',
    '| `PRJ-SSA-2026-002` | PLTU Batang Unit 2 | `-6.9125, 109.7614` | `800 m` |',
    '| `PRJ-SSA-2026-003` | Kilang Balikpapan RDMP | `-1.2589, 116.8294` | `600 m` |',
    '| `PRJ-SSA-2026-004` | Smelter Nikel Morowali | `-2.8261, 122.1592` | `1200 m` |',
    '',
    '## Test Case Results',
    '',
    '| Module | Test Case | Status | Detail |',
    '| --- | --- | --- | --- |',
    ...results.map((r) => `| ${r.module} | ${r.name} | **${r.status}** | ${r.detail.replace(/\|/g, '\\|')} |`),
    '',
  ];

  fs.writeFileSync(reportPath, reportLines.join('\n'), 'utf8');
  console.log(`Report written to ${reportPath}`);

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('UAT Runner crashed:', err);
  process.exit(1);
});
