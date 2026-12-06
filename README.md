# PT Sepuluh Sumber Anugerah (PT SSA) — EPC Operations Portal (PoC)

Modular-monolith EPC Operations Portal + decoupled Field Attendance Micro-App for **PT Sepuluh Sumber Anugerah (EPC Grade 7)**, engineered for direct migration to isolated Proxmox VE VMs/databases per domain.

![PT SSA PoC Architecture](docs/architecture-ssa-poc.svg)

- **Frontend Architecture**: [`docs/FOLDER-STRUCTURE.md`](docs/FOLDER-STRUCTURE.md) — 4-layer separation (`components/ui/`, `portals/` [8 division portals], `features/` [11 modular features with local `components/`], and thin `app/` route wrappers).
- **Automated E2E UAT**: [`docs/UAT-REPORT.md`](docs/UAT-REPORT.md) — **33/33 PASS** across all modules, 52-user 1-year history, 4 EPC sites, RBAC boundaries, Excel/PDF generation, 1:1 biometric & liveness gates, authoritative WIB world clock, and photo storage security.
- **Executive Visual Showcase**: [`docs/PT-SSA-EPC-Operations-Portal-Showcase.docx`](docs/PT-SSA-EPC-Operations-Portal-Showcase.docx) — 15 high-resolution operational screenshots across all 11 modules & mobile view (zero login screens), compiled via `npm run showcase:capture && npm run showcase:docx`.

---

## Service Topology (`docker-compose.yml`)

| Service | Role | Port / Exposure |
|---|---|---|
| `nginx` | Reverse proxy (`/` → portal, `/attendance` → micro-app) | `80:80` |
| `portal` | Next.js 16 standalone ERP portal + REST APIs + `ssa_uploads` volume | `3000` (internal) |
| `attendance-app` | Decoupled Vite/Node Field Attendance Micro-App (`iframe` + `postMessage`) | `3001` (internal) |
| `postgres` | PostgreSQL 16 with 4 isolated schemas (`public`, `epc`, `hr`, `audit`) | `5432:5432` |
| `stirling-pdf` | Multi-division Master BoQ PDF merger | `8080` (internal) |
| `mailpit` | Local SMTP trap (`:1025`) & web inbox (`:8025`) for HRD/Payroll email testing | `8025:8025` |
| `n8n` *(optional)* | `--profile n8n` — external AI Price Audit & webhook workflow engine | `5678:5678` |
| `minio` *(optional)* | `--profile minio` — on-premise S3-compatible object storage for Proxmox | `9000:9000`, `9001:9001` |

---

## 11 Implemented Business Modules

| # | Module | Key Capabilities |
|---|---|---|
| 1 | **Overview (8 Dedicated Portals)** | Role-scoped command dashboards for HR Central, Director, Estimator, Procurement, Civil, Mechanical, Electrical, and Site Worker, including `<ExecutiveComboChart />` budget absorption analytics. |
| 2 | **Projects** | 4-site EPC project registry with GPS coordinates, configurable geofence radii (`>= 100m`), and regional pricing anchor. |
| 3 | **Multi-Division BoQ** | `Material \| Upah \| Equipment` worksheet, BPS IKK sync, HITL manual lock, EPC RAB recapitulation (`Direct Cost`, `Indirect/HSE`, `OHP %`, `Contingency %`, `DPP`, `PPN 11%`), `.xlsx` template/dry-run import & multi-sheet export, `Rev.0` vs `Rev.1` snapshot diffs, partial MTO-to-PR budget control, and Stirling-PDF merge. |
| 4 | **Procurement & DOA** | PR/RFQ vendor comparison matrix, BoQ budget ceiling tracking, and 2-stage Delegation of Authority (`< Rp 500M` HR Admin / Director vs `>= Rp 500M` Director). |
| 5 | **Suppliers** | EPC vendor master registry with category, rating, and NPWP/compliance metadata. |
| 6 | **Attendance** | HR cross-division live monitor across all 4 sites with deduplicated `<ExecutiveComboChart />` click-to-filter, HR location management (`>= 100m` + on-demand Leaflet map pinpicker + `WARN_ONLY`/`BLOCK_CHECK_IN` HSE policies), national holidays (`hr.PublicHoliday`), monthly recap CSV, and on-demand photo preview. |
| 7 | **Absence** | Decoupled iframe micro-app with server-randomized 4-way head-pose liveness + one-time nonce, `@vladmandic/human` 1:1 face matching, 18h cross-midnight shift pairing, GPS Haversine geofencing, IndexedDB offline queue, and RBAC photo storage. |
| 8 | **Employees & HRD Documents** | 52-user manpower/HSE roster + 5 HRD document types (`ANNUAL`, `SICK`, `PERMIT_TO_WORK`, `SITE_ASSIGNMENT`, `HSE_CLEARANCE`), duplicate `409` guard, SHA-256 stamped PDF, and auto email dispatch. |
| 9 | **Payroll & Slips** | Attendance-linked monthly payroll run with `DDMMYYYY` password-encrypted PDF payslips and batch dispatch. |
| 10 | **My Finance & Income** (`/dashboard/finance`) | 12-month payslip ledger (`12` closed months + live MTD), `6M \| 12M` interactive dual-axis `<ExecutiveComboChart />`, 1721-A1 tax/BPJS summary, and employee expense/reimbursement claims for all 8 portals. |
| 11 | **Webhook & AI Audit** | HMAC-SHA256 `WebhookOutbox`, `local_simulator` / `n8n` switch, in-app Email Dispatch Log, and HITL decision queue. |

### Executive Analytics
Zero-dependency SVG + HTML `<ExecutiveComboChart />` (`components/ui/ExecutiveComboChart.tsx`) powers interactive dual-axis clustered bar + trend line visualizations across **My Finance**, **Multi-Division BoQ**, **Attendance Monitor**, **Director Overview**, and **HR Central Command**, featuring collision-proof wrapped X-axis labels, clickable legend toggles, edge-aware tooltips, and click-to-filter drill-down.

---

## Security & Storage Highlights

- **Zero Base64 Blobs in PostgreSQL**: `lib/storage.ts` validates uploaded images (`<= 2 MB`, JPEG `FF D8 FF` / PNG `89 50 4E 47` magic bytes), writes binary files under the fixed `storage/uploads` root (S3/MinIO-ready via `STORAGE_DRIVER`), and stores only `/api/attendance/photos/...` in `hr.AttendanceLog.photoUrl`.
- **RBAC Photo Streaming**: `GET /api/attendance/photos/[...key]` enforces `requireApiSession` (`401` unauthenticated, `403` non-owner non-HR/Director, `400` on path traversal / invalid segments) and streams with `X-Content-Type-Options: nosniff` and `Cache-Control: private, max-age=3600`.
- **API, Webhook & Time Hardening**: `requireApiSession` role checks on all routes, HMAC-SHA256 + 5-minute replay-window verification on `/api/callbacks/n8n`, same-origin `postMessage` handshake for the attendance iframe, and **Authoritative WIB World Clock** (`lib/worldTime.ts`, `/api/system/time`, `LiveWorldClock`, SSE `/api/attendance/stream`, `CLIENT_CLOCK_DRIFT` guard, and `SEED_TODAY_ATTENDANCE="false"` pure live mode).

---

## 4-Site EPC Simulation Matrix

| Project Code | Site Name | Region Code | Geofence Radius |
|---|---|---|---|
| `PRJ-SSA-2026-001` | Workshop Fabrikasi Cikande | `BANTEN-CIKANDE` | `350 m` |
| `PRJ-SSA-2026-002` | PLTU Batang Unit 2 | `JATENG-BATANG` | `800 m` |
| `PRJ-SSA-2026-003` | Kilang Balikpapan RDMP | `KALTIM-BALIKPAPAN` | `600 m` |
| `PRJ-SSA-2026-004` | Smelter Nikel Morowali | `SULTENG-MOROWALI` | `1200 m` |

---

## 52-User Simulation & 8 Primary Demo Accounts

Password for all seeded accounts: `SsaDemo2026!`

The seeded environment includes a **52-user, 1-year reconciled simulation (12 closed months + live MTD)** across all 8 divisions and 4 EPC sites (25,000+ attendance logs with `LATE`/`OVERTIME`/`EARLY_OUT`, 624 payslips, approved leaves/PTW, attendance corrections, and expense claims). All 52 accounts are searchable on `/login` via **Direktori Simulasi 52 Akun**, alongside the 8 primary role shortcuts:

| Email | Role | Portal / Scope |
|---|---|---|
| `hr.admin@ptssa.co.id` | `HR_ADMIN` | HR Central Command, Attendance Monitor, Employees & HRD Docs, Payroll |
| `director@ptssa.co.id` | `DIRECTOR` | Executive Overview, `>= Rp 500M` DOA Approval, Master BoQ |
| `estimator@ptssa.co.id` | `ESTIMATOR` | Multi-Division BoQ, BPS IKK Sync, AI Price Audit |
| `procurement@ptssa.co.id` | `PROCUREMENT` | Suppliers, RFQ Matrix, Purchase Requests & POs |
| `civil@ptssa.co.id` | `ENG_CIVIL` | Civil & Structural BoQ Division + Self Absence |
| `mechanical@ptssa.co.id` | `ENG_MECHANICAL` | Mechanical & Piping BoQ Division + Self Absence |
| `electrical@ptssa.co.id` | `ENG_ELECTRICAL` | Electrical & Instrumentation BoQ Division + Self Absence |
| `worker.welder@ptssa.co.id` | `WORKER` | Field GPS Absence Check-In, HSE Gate, Personal Payslips |
| `doc.control@ptssa.co.id` | `DOC_CONTROL` | Controlled Documents & Delivery Verification |
| `legal@ptssa.co.id` | `LEGAL` | Vendor KYC, Contracts & Guarantee Radar |
| `accounting@ptssa.co.id` | `ACCOUNTING` | Three-Way Match, AP & Project P&L |

Vendor portal accounts (same seeded password): `vendor.grp@vendor-demo.id`, `vendor.sbf@vendor-demo.id`, and `vendor.schneider@vendor-demo.id`.

---

## Quick Start & Optional Integrations

### Docker Compose (Recommended)
```bash
cp .env.example .env
docker compose up -d --build
npx prisma db push && npx tsx prisma/seed.ts
```
Open `http://localhost` (via Nginx) and `http://localhost:8025` (Mailpit inbox).

### Local Development
```bash
npm install
npx prisma db push && npx tsx prisma/seed.ts
npm run dev
# In a second terminal:
cd services/attendance-app && npm install && npm run dev
```

### Optional Integrations (`.env` / Compose Profiles)
- **Live Email (Gmail SMTP)**: Set `SMTP_HOST="smtp.gmail.com"`, `SMTP_PORT="587"`, `SMTP_SECURE="false"`, `SMTP_USER`, `SMTP_PASS` (App Password), and optionally `SMTP_OVERRIDE_TO` for safe testing.
- **Live BPS IKK API**: Set `BPS_API_KEY` and `BPS_IKK_VAR_ID` (falls back to `BPS_SNAPSHOT_FALLBACK` when unset).
- **Live n8n Workflows**: Set `AUTOMATION_MODE="n8n"` and start with `docker compose --profile n8n up -d`.
- **MinIO S3 Storage**: Start with `docker compose --profile minio up -d` (console on `:9001`).

### Automated UAT Harness
```bash
UAT_BASE_URL=http://localhost:3000 npm run uat
```

See [docs/UAT-REPORT.md](docs/UAT-REPORT.md) for the latest recorded verification and [docs/INFRASTRUCTURE-RUNBOOK.md](docs/INFRASTRUCTURE-RUNBOOK.md) for production cutover and rollback steps. A UAT pass requires a running seeded database and application server.
