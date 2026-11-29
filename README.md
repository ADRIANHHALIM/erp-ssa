# PT SSA — EPC & Construction Operations Portal

An enterprise Proof-of-Concept (PoC) operations platform purpose-built for **PT Sepuluh Sumber Anugerah (PT SSA)**, an Indonesian **EPC & Steel Structure General Contractor**.

Re-orchestrated from a generic template into a domain-focused construction & engineering platform with **PostgreSQL multi-schema isolation** (`public`, `epc`, `hr`, `audit`), **server-enforced RBAC**, a **deterministic Regional BoQ Pricing Engine**, **Procurement Handoff**, **HR Command Center with Stirling-PDF encrypted payslips**, and an **HMAC-SHA256 Webhook Outbox** ready for **n8n AI Agents**.

---

## Architecture Overview

![PT SSA Architecture Schematic](./docs/architecture-ssa-poc.svg)

| Layer | Technology |
| :--- | :--- |
| **Portal & APIs** | Next.js `16.2.4` (App Router, Turbopack, `output: "standalone"`), React `19.2.4`, TypeScript `5` |
| **Styling** | Tailwind CSS `4` — 60/30/10 Industrial EPC Palette (`#F7F6F2` / `#FFFFFF` / `#1E242B` / `#C2410C`) |
| **Database & ORM** | PostgreSQL `16` + Prisma `7.8.0` (`@prisma/adapter-pg`, schemas: `public`, `epc`, `hr`, `audit`) |
| **Auth & Validation** | `jose` HS256 JWT in `HttpOnly` + `SameSite=Lax` cookie (`ssa_session`), `bcryptjs`, `zod` |
| **Automation & PDF** | Dual-mode `AUTOMATION_MODE` (`local_simulator` \| `n8n`), `HMAC-SHA256` Outbox, `Stirling-PDF` |
| **Ingress & Infra** | Docker Compose + NGINX Reverse Proxy (`:80` routing `/` and `/attendance/`) |

---

## Core EPC & HR Modules

### 1. Global Project Context & Role-Based Portal Shell
- Unified top-bar **Active Project Selector** (`PRJ-SSA-2026-001` Cikande Workshop, `PRJ-SSA-2026-002` PLTU Batang Unit 2).
- Server-enforced RBAC across 5 EPC roles: `HR_ADMIN`, `ESTIMATOR`, `PROCUREMENT`, `ENGINEER`, and `WORKER`.
- Next.js `proxy.ts` route protection on `/dashboard/**` and `/api/**`.

### 2. BoQ Pekerjaan Struktur & Regional Pricing Engine (`/dashboard/boq`)
- Deterministic server-side pricing (`lib/boqPricing.ts`):
  $$\text{unitRateApplied} = \text{round}\big((\text{baseMaterialRate} \times \text{materialIndex}) + (\text{baseLaborRate} \times \text{laborIndex}) + \text{baseEquipmentRate}\big)$$
- Instant **Regional Pricing Switcher** (`BANTEN-CIKANDE` base `1.00x`, `JATENG-BATANG`, `KALTIM-BALIKPAPAN`) recalculating direct costs, steel tonnage, mobilization from Cikande workshop, and variance vs. workshop base inside `prisma.$transaction`.
- Workflow transitions: **Run AI Price Audit** → **Approve BoQ** (`boq.approved` outbox event) → **Convert to Purchase Request**.

### 3. Procurement & Vendor Comparison Matrix (`/dashboard/procurement`)
- Converts approved BoQs into `OPEN_BIDDING` Purchase Requests (`PR-SSA-2026-XXX`) with BoQ budget ceiling.
- Side-by-side **Vendor Comparison Matrix** highlighting `LOWEST COST` and budget variance `%`.
- **Award PO** transitions PR to `PO_ISSUED` and queues `procurement.po_issued` in `audit.webhook_outbox`.

### 4. HR Command Center & Encrypted Payslips (`/dashboard/employees`, `/dashboard/payroll`)
- **Manpower & HSE Registry**: Tracks site assignments and flags expiring/expired HSE certifications (e.g., expired `Welder 6G Migas/BNSP`).
- **Leave & Permit-to-Work (PTW)**: Worker/HR submissions enqueue `hr.leave_submitted` with site headcount context for AI coverage advisory.
- **Payroll & Stirling-PDF**: Deterministic BPJS Kesehatan (1%), BPJS TK (3%), and PPh21 deductions; **Download PDF** encrypts payslips via `Stirling-PDF` using the employee's `DDMMYYYY` birth date.

### 5. Webhook Outbox & AI HITL Audit (`/dashboard/audit`)
- **Dual-Mode Dispatcher (`AUTOMATION_MODE`)**:
  - `local_simulator` (default for `localhost` demos): Mirrors n8n workflows locally, signs & self-verifies `HMAC-SHA256` callbacks, and populates **AI Approval Queue (HITL)** without requiring an active n8n container.
  - `n8n`: Dispatches signed webhooks to `N8N_WEBHOOK_BASE_URL` using the 3 importable workflows in `infra/n8n/workflows/`.

---

## Getting Started

### 1. Environment Setup
```bash
cp .env.example .env
npm install
```

### 2. Database & Seed (PostgreSQL)
Start PostgreSQL (or run `docker compose up -d postgres stirling-pdf`), then push the multi-schema Prisma definitions and seed PT SSA data:
```bash
npx prisma generate
npx prisma db push
npx tsx prisma/seed.ts
```

### 3. Run Development Server
```bash
npm run dev
```
Open [http://localhost:3000/login](http://localhost:3000/login).

### Demo Accounts (Password: `SsaDemo2026!`)
| Role | Email | Scope |
| :--- | :--- | :--- |
| **HR_ADMIN** | `hr.admin@ptssa.co.id` | Full portal, HR, Payroll, Stirling-PDF, HITL |
| **ESTIMATOR** | `estimator@ptssa.co.id` | Projects, Regional BoQ Engine, PR Conversion |
| **PROCUREMENT** | `procurement@ptssa.co.id` | Purchase Requests, Vendor Quotes, PO Award |
| **ENGINEER** | `engineer@ptssa.co.id` | Site Projects, BoQ Review, HSE & HITL |
| **WORKER** | `worker.welder@ptssa.co.id` | Attendance, Leave/PTW, Personal Payslips |

### Full Docker Stack
```bash
# Default stack (PostgreSQL + Stirling-PDF + Next.js Portal + NGINX)
docker compose up -d --build

# Optional: include live n8n container
docker compose --profile n8n up -d --build
```
