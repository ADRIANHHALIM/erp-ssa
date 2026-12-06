# PT SSA EPC Portal — Full 10-Module E2E UAT Report

- **Executed At:** 2026-12-06T13:29:59.084Z
- **Target URL:** http://127.0.0.1:3109
- **Summary:** **33/33 PASS** (0 FAIL)
- **Database:** Local PostgreSQL 14; `prisma db push --force-reset` and full seed both succeeded before this run.
- **Runner:** `UAT_BASE_URL=http://127.0.0.1:3109 node --import tsx scripts/run-uat.ts` (the `tsx` CLI's IPC listener was denied by this environment).

> **Coverage boundary:** This 33-case run verifies the existing 10-module EPC/HR/attendance/BoQ harness. It does **not** yet exercise the Phase 23 Tender-to-Cash chain end-to-end (KYC → vendor bid/TBE/CBE/BAFO/BAN → PO/delivery verification → AP three-way match → project P&L). Keep Phase 23 acceptance marked pending until dedicated cases for that workflow are added to `scripts/run-uat.ts` and pass.

## Phase 24 issues resolved during verification

- The production proxy rejected signed Bearer attendance embed tokens before the check-in route could validate them. `/api/attendance/check-in` now bypasses only the proxy cookie gate; the route still validates the signed embed token or an existing session. The full attendance token/liveness/geofence cases pass.
- Static local storage is confined to `storage/uploads`; validated keys are joined beneath that root, and persisted uploads are excluded from the standalone output trace. The production build now completes without the previous Turbopack NFT tracing warning.
- Local upload MIME detection preserves the leading dot on file extensions, so the stored JPEG photo is served as `image/jpeg`.

## 4-Site EPC Simulation Matrix

| Project Code | Site Name | Coordinates | Radius |
| --- | --- | --- | --- |
| `PRJ-SSA-2026-001` | Workshop Fabrikasi Cikande | `-6.2146, 106.3827` | `350 m` |
| `PRJ-SSA-2026-002` | PLTU Batang Unit 2 | `-6.9125, 109.7614` | `800 m` |
| `PRJ-SSA-2026-003` | Kilang Balikpapan RDMP | `-1.2589, 116.8294` | `600 m` |
| `PRJ-SSA-2026-004` | Smelter Nikel Morowali | `-2.8261, 122.1592` | `1200 m` |

## Test Case Results

| Module | Test Case | Status | Detail |
| --- | --- | --- | --- |
| M1 Overview & Auth | Unauthenticated /api/overview returns 401 | **PASS** | HTTP 401 enforced |
| M1 Overview & Auth | Login all 12 internal and vendor accounts | **PASS** | 12/12 internal and vendor sessions active |
| M2 Projects | GET /api/projects returns all 4 sites with unique GPS & radii | **PASS** | 4 projects verified (PRJ-SSA-2026-001, PRJ-SSA-2026-002, PRJ-SSA-2026-003, PRJ-SSA-2026-004) |
| M1 Overview & Auth | GET /api/overview succeeds across all 4 projects | **PASS** | 4/4 project overviews returned HTTP 200 |
| M2 Projects | PATCH /api/projects/[id] updates and restores geofence radius | **PASS** | PRJ-SSA-2026-001 radius toggled 350m -> 375m -> 350m |
| M3 Multi-Division BoQ | POST /api/regions/sync-bps syncs all 4 regions & preserves HITL edits | **PASS** | 4 regions synced (BPS_SNAPSHOT_FALLBACK) |
| M3 Multi-Division BoQ | RBAC: ENG_CIVIL blocked (403) from editing ELECTRICAL_INSTRUMENT section | **PASS** | Cross-division edit rejected with HTTP 403 |
| M3 Multi-Division BoQ | ENG_ELECTRICAL inline rate edit sets isManuallyEdited & submits section | **PASS** | Inline total=172.000.000 IDR, isManuallyEdited=true |
| M3 Multi-Division BoQ | HR_ADMIN sends section reminder & creates target notification | **PASS** | Reminder dispatched and notification readable |
| M3 Multi-Division BoQ | PRJ-003 AI Price Audit creates SSA BoQ Price Auditor task | **PASS** | BoQ AI audit triggered for PRJ-SSA-2026-003 |
| M3 Multi-Division BoQ | PRJ-001 Master BoQ PDF export returns valid %PDF- bytes | **PASS** | Master BoQ PDF valid (14529 bytes) |
| M5 Suppliers | PROCUREMENT registers a new EPC supplier | **PASS** | Registered SUP-UAT-98181 |
| M4 Procurement & DOA | DOA Enforcement: >=500M requires DIRECTOR (HR_ADMIN gets 403), <500M allows HR_ADMIN | **PASS** | PR-101 (403 HR / 200 Director) & PR-102 (200 HR_ADMIN) verified |
| M6 Attendance Monitor | RBAC: Non-HR (ENG_CIVIL) receives 403 on GET /api/attendance/monitor | **PASS** | HTTP 403 enforced for non-HR role |
| M6 Attendance Monitor | HR_ADMIN fetches cross-division monitor across all 4 sites | **PASS** | 0/52 present across 10 divisions |
| M7 Absence 4-Site GPS | All 4 sites validate geofence (wrong-site 422, low-liveness 422, valid 200) | **PASS** | 4/4 sites passed wrong-site 422, incomplete 4-way liveness 422, and check-in/pairing |
| M7 Absence 4-Site GPS | Expired HSE worker (Agus Pratama) triggers hseWarning, duplicate 409, and scope=self | **PASS** | HSE_EXPIRED warning, duplicate CLOCK_IN 409, & scope=self strictly isolated |
| M7 Photo Storage & RBAC | CLOCK_OUT offloads JPEG to /api/attendance/photos/... with 401/403/200 & traversal guard | **PASS** | Stored at /api/attendance/photos/attendance-photos/PRJ-SSA-2026-002/2026-12/1796563798359-SSA-2024-089-39cdd9fadbde.jpg; 401/403/200 (FF D8 FF) & traversal 400 verified |
| M6 HR Locations & 100m Rule | POST /api/attendance/locations enforces radiusM >= 100 & HR_ADMIN RBAC | **PASS** | RBAC 403, radiusM=50 -> 400, and LOC-UAT-98414 (120m) -> 201 verified |
| M7 Corrections & Recap CSV | Worker submits correction -> HR approves -> Monthly Recap & CSV verified | **PASS** | Correction approved, 52 recap rows & CSV export verified |
| M8 Employees & HSE | GET /api/hr/employees exposes VALID, EXPIRING_SOON, EXPIRED & HRD Doc -> Duplicate 409 -> Approve + PDF | **PASS** | HSE (VALID/EXPIRED/EXPIRING_SOON), dup 409, STG/SSA/2026/12/7092, PDF (2697B), email=SIMULATED_LOCAL |
| M12 52-User & Personal Finance | 52+ employees, 3-role my-summary YTD, expense RBAC (403/200), & Oct 2026 history photo RBAC | **PASS** | 52 employees, 3-role YTD finance, expense RBAC, & 2026-10 photo 200/403 verified |
| M13 Biometric 1:1, Nonce, HSE Block & Holidays | Randomized sequence/nonce replay (422), 1:1 face match & reset, BLOCK_CHECK_IN (422), & PublicHoliday recap | **PASS** | Randomized sequence/nonce 422, 1:1 face enroll/match/mismatch/reset, HSE BLOCK_CHECK_IN 422, & PublicHoliday recap verified |
| M9 Payroll & Slips | Payroll run generates attendance-linked payslips, valid PDF, and dispatches slips | **PASS** | 52 payslips generated, PDF valid (2556B), dispatched |
| M10 Webhook & AI Audit | Callback rejects invalid HMAC (401) and stale timestamp (401) | **PASS** | Invalid HMAC (401) & stale >5m timestamp (401) rejected |
| M10 Webhook & AI Audit | GET /api/audit lists AI tasks, Email Dispatch Log & HITL decision updates task | **PASS** | 50 AI tasks & 55 email dispatch logs verified |
| M14 Enterprise BoQ | RAB recapitulation & PATCH /api/boq/[id]/rab-rates updates OHP/Contingency/PPN | **PASS** | RAB OHP/Cont/PPN updated & verified (Grand Total Inc. PPN: Rp 3.627.167.894) |
| M14 Enterprise BoQ | Excel template, dry-run import (formula sanitization), and multi-sheet RAB export | **PASS** | Template (19930B), Dry-Run sanitized ("SUM(1+1) Pekerjaan Uji Formula"), Export (5 sheets) |
| M14 Enterprise BoQ | GET /api/boq/[id]/revisions returns Rev.0 snapshot & live items for diff | **PASS** | 1 revision snapshot(s) verified (Rev.0 (Initial Submission)) |
| M14 Enterprise BoQ | Partial MTO-to-PR enforces remaining quantity cap (400 over-budget) and creates partial PR | **PASS** | Over-budget rejected (400), partial PR PR-SSA-2026-105 created |
| M16 Authoritative World Clock | GET /api/system/time returns Asia/Jakarta WIB within 5s & DB has zero future timestamps | **PASS** | WIB 2026-12-06 20:29:58 WIB verified; 0 future timestamps |
| M16 Authoritative World Clock | Tampered clientTimestampMs (-3h) flags CLIENT_CLOCK_DRIFT & monitor reflects real WIB date | **PASS** | CLIENT_CLOCK_DRIFT flagged & monitor defaulted to 2026-12-06 WIB |
| M17 1-Year 52-User History | All 52 users have 12-month payslips with overtime, lateness, 10-month-old logs, and zero Base64/future rows | **PASS** | 3 sampled roles verified with >= 12 payslips, OT + late, 2026-02 logs, 0 Base64/future rows |
