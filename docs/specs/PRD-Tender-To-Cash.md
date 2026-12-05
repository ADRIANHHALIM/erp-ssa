# PRD: PT SSA Integrated Tender-to-Cash Platform

**Version:** 1.0 (Locked)  
**Target:** PT Sepuluh Sumber Anugerah (EPC Grade 7)  
**Scope:** 6 Internal Teams (`PROPOSAL/ESTIMATOR`, `PROCUREMENT`, `DOC_CONTROL`, `LEGAL`, `ACCOUNTING`, `HR_ADMIN` + `DIRECTOR` / Engineering / Field) + Isolated `VENDOR` Portal.

---

## 1. 8-Stage Tender-to-Cash Lifecycle

| Stage | Code | Owner | Entry Gate | Exit Gate |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `TENDER_OPEN` | Proposal / Estimator | Tender dossier & client BoQ uploaded | Internal BoQ/MTO baseline locked (`Rev.0`) |
| 2 | `INQUIRY_SENT` | Procurement | Approved MTO lines released for RFQ | RFQ packages dispatched to qualified vendors |
| 3 | `SEALED_BIDDING` | Vendor + Procurement | Bid window open (`bidDeadlineAt` WIB) | Deadline reached or all invited bids submitted |
| 4 | `TBE_CBE_BAFO` | Engineering + Procurement | Sealed bids unsealed post-deadline | TBE passed, CBE ranked, Adaptive BAFO closed |
| 5 | `BID_SUBMITTED` | Proposal + Director | Final vendor cost rolled up into RAB | Client tender package bundled & submitted |
| 6 | `AWARDED_ACTIVE` | Legal + Procurement | Client LOA/Contract signed | Subcontract/PO issued + Bank Guarantee active |
| 7 | `DELIVERY_BAST` | Doc Control + Field | Goods/services delivered on site | BAST / Delivery Doc verified (`SUPERSEDED` rules enforced) |
| 8 | `INVOICED_PAID` | Accounting + HR | 3-Way Match passed (`PO + BAST + Invoice`) | Payment settled & Project P&L reconciled |

---

## 2. RBAC & Segregation of Duties (SoD) Matrix

| Role | Primary Surface | Core Write Permissions | Hard SoD Restrictions |
| :--- | :--- | :--- | :--- |
| `ESTIMATOR` / `PROPOSAL` | `erp.ptssa.co.id` | BoQ/RAB, Addendum Delta Diff, Historical Price Library, AI HITL Lock | Cannot award vendor POs or approve invoices |
| `PROCUREMENT` | `erp.ptssa.co.id` | RFQ dispatch, Interactive Excel Playground, What-If Sheet, CBE, PO draft | Cannot unseal bids before deadline; cannot pass TBE alone; cannot self-approve DOA `>= Rp 500 Jt` |
| `ENG_CIVIL` / `ENG_MECHANICAL` / `ENG_ELECTRICAL` | `erp.ptssa.co.id` | Division BoQ worksheets, MTO-to-PR, Technical Bid Evaluation (TBE) | Cannot view commercial prices (`CBE`) during TBE or access HR/Payroll/Audit |
| `DOC_CONTROL` | `erp.ptssa.co.id` | Drawing/spec revisions, `SUPERSEDED` watermarking, PDF tender bundling, BAST verification | Cannot alter commercial pricing or approve POs |
| `LEGAL` | `erp.ptssa.co.id` | Contract Risk Checklist, SLA/LD clauses, Bank Guarantee H-30/H-14/H-7 radar | Cannot issue POs or release payments |
| `ACCOUNTING` | `erp.ptssa.co.id` | 3-Way Matching (`PO + Verified Delivery Doc + Vendor Invoice`), AP ledger | Cannot create POs or verify physical BAST delivery docs |
| `HR_ADMIN` | `erp.ptssa.co.id` | Manpower roster, K3/HSE clearance, Attendance, Payroll, Project P&L labor cost | Cannot approve commercial POs |
| `DIRECTOR` | `erp.ptssa.co.id` | Final DOA approval (`>= Rp 500 Jt`), Master BoQ sign-off, Contract execution | Read-only on accounting entries; actions logged to `AuditLog` |
| `VENDOR` | `vendor.ptssa.co.id` | Bid submission (Form/Excel/Hybrid), BAFO counter-response, Invoice upload, Payment tracker | **Strict tenant isolation**: scoped exclusively to `session.supplierId`; zero access to internal BoQ, budgets, or competing bids |

---

## 3. Core Commercial & Evaluation Rules

1. **Two-Gate Evaluation (`TBE` before `CBE`)**:
   - Commercial Bid Evaluation (`CBE`) remains locked until Technical Bid Evaluation (`TBE`) is scored and marked `PASS` or `FAIL` by Engineering.
   - Vendors failing `TBE` are excluded from `CBE` ranking and `BAFO`.
2. **Abnormally Low Bid (`-25%` Threshold)**:
   - Any vendor bid total `< 0.75 * ownerEstimateTotal` (or `< 0.75 * medianPassedBid`) is automatically flagged `ABNORMALLY_LOW_BID` and requires explicit Estimator/Engineering justification before award.
3. **Incomplete Bid Exclusion**:
   - Bids missing mandatory MTO line prices are flagged `INCOMPLETE_BID` and excluded from lump-sum lowest-bid ranking until clarified or normalized in the What-If Working Sheet.
4. **Adaptive BAFO**:
   - **Default (`BLIND_COUNTER_OFFER`)**: Procurement sends targeted ceiling/line counter-offers privately per vendor; vendors never see competitor prices.
   - **Optional (`RANK_ONLY_BAFO`)**: Allowed only when `>= 3` `TBE`-passed vendors compete on standardized commodity items; exposes anonymous rank (`#1`, `#2`, `#3`) without competitor identities or amounts.
5. **3-Way Matching**:
   - Invoice payment release requires an exact reconciliation across:
     - Approved `PurchaseOrder` (`poAmount`, `poQty`)
     - Verified `DeliveryDocument` / `BAST` (`acceptedQty`, signed by `DOC_CONTROL` / Site)
     - `VendorInvoice` (`invoiceAmount`, tax/PPN 11%, NPWP)
   - Any variance above configured tolerance blocks settlement and routes to exception review.
