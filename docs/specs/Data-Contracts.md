# Data Contracts: Schemas, APIs, Webhooks & Tenant Isolation

**Version:** 1.0 (Locked)

---

## 1. PostgreSQL Schema Boundaries

| Schema | Domain | Core Entities (Existing + Target) |
| :--- | :--- | :--- |
| `public` | Identity & Org | `Organization`, `User` (`UserRole` incl. `DOC_CONTROL`, `LEGAL`, `ACCOUNTING`, `VENDOR`), `Session` |
| `epc` | Projects & BoQ | `Region`, `Project`, `ProjectStageTransition`, `MaterialCatalog`, `Boq`, `BoqSection`, `BoqItem`, `BoqRevisionSnapshot`, `HistoricalUnitRate` |
| `procurement` | Tender, RFQ & PO | `Supplier`, `PurchaseRequest`, `RfqPackage`, `VendorBid`, `VendorBidLine`, `TbeEvaluation`, `BafoRound`, `PurchaseOrder` |
| `doccontrol` | Drawings & BAST | `ControlledDocument`, `DocumentRevision` (`ACTIVE | SUPERSEDED`), `DeliveryDocument` (`BAST`) |
| `legal` | Contracts & Bonds | `ContractReviewChecklist`, `BankGuarantee` (`BID_BOND | PERFORMANCE_BOND | APG`, `expiryDate`) |
| `accounting` | AP & 3-Way Match | `VendorInvoice`, `ThreeWayMatchResult` (`MATCHED | DISCREPANCY | PAID`), `PaymentVoucher` |
| `hr` | Workforce & Payroll | `Employee`, `AttendanceLocation`, `AttendanceLog`, `LeaveRequest`, `PayrollRun`, `PayrollItem`, `ExpenseClaim` |
| `audit` | Governance | `AiApprovalTask`, `WebhookOutbox`, `EmailDispatchLog`, `AuditLog`, `Notification` |

---

## 2. Vendor Session & Tenant Isolation Contract

- **Cookie / JWT Claims for `VENDOR`**:
  - `sub`: `User.id`
  - `role`: `"VENDOR"`
  - `supplierId`: **required** non-empty UUID bound to `Supplier.id`
- **Mandatory Server Enforcement**:
  1. Every `/api/vendor/*` route calls `requireVendorSession()` which extracts `session.supplierId` directly from the signed JWT — **never** from request query/body.
  2. All Prisma queries in `/api/vendor/*` MUST include `where: { supplierId: session.supplierId }`.
  3. `vendor.ptssa.co.id` Nginx ingress injects `X-Portal-Surface: vendor`; `proxy.ts` blocks `VENDOR` sessions from `/dashboard/*` internal routes and blocks internal-only APIs (`/api/boq`, `/api/hr`, `/api/audit`).

---

## 3. Key API Payload Contracts

### `POST /api/procurement/rfq/[rfqId]/tbe`
- **Roles**: `ENG_CIVIL`, `ENG_MECHANICAL`, `ENG_ELECTRICAL`, `ESTIMATOR`
- **Body**: `{ vendorBidId: string, technicalScore: number, status: 'PASS' | 'FAIL', notes: string }`
- **Rule**: `CBE` endpoints return `409 Conflict` until all submitted bids for `rfqId` have a TBE decision.

### `POST /api/procurement/rfq/[rfqId]/bafo`
- **Roles**: `PROCUREMENT`
- **Body**: `{ mode: 'BLIND_COUNTER_OFFER' | 'RANK_ONLY_BAFO', targetCeilingIdr?: number, invitedBidIds: string[], deadlineWibIso: string }`
- **Rule**: `RANK_ONLY_BAFO` rejected (`400`) unless `invitedBidIds.length >= 3` and all have `TBE = PASS`.

### `POST /api/accounting/three-way-match`
- **Roles**: `ACCOUNTING`
- **Body**: `{ purchaseOrderId: string, deliveryDocId: string, vendorInvoiceId: string }`
- **Response**: `{ matchStatus: 'MATCHED' | 'DISCREPANCY', qtyDelta: number, amountDeltaIdr: number, blockingReasons: string[] }`

---

## 4. Object Storage Key Prefixes (`STORAGE_DRIVER=local|s3`)

| Prefix | Content | Max Size |
| :--- | :--- | :--- |
| `vendor-bids/` | Vendor `.xlsx` bids, signed commercial PDFs | 25 MB |
| `documents/` | Drawings, specs, `SUPERSEDED` & bundled tender PDFs | 25 MB |
| `legal/` | Signed contracts, Bank Guarantee scans | 25 MB |
| `invoices/` | Vendor tax invoices, e-Faktur, payment receipts | 25 MB |
| `attendance-photos/` | Check-in/out biometric snapshots (migrated from `attendance/`) | 2 MB |

---

## 5. WebhookOutbox Event Types (HMAC-SHA256 Signed)
- `TENDER_STAGE_CHANGED`
- `VENDOR_BID_SUBMITTED`
- `BAFO_ROUND_OPENED`
- `DOCUMENT_SUPERSEDED`
- `BANK_GUARANTEE_EXPIRING` (`H30 | H14 | H7`)
- `THREE_WAY_MATCH_COMPLETED`
