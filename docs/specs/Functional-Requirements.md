# Functional Requirements: 6-Team Tender-to-Cash + Vendor Portal

**Version:** 1.0 (Locked)

---

## 1. Proposal / Estimator Team (`ESTIMATOR`)
- **FR-PROP-01 — Addendum Delta Diff**: Compare `Rev.N` vs `Rev.N-1` BoQ snapshots line-by-line (added, removed, qty delta, rate delta, total delta) with exportable `.xlsx` / `.pdf` summary.
- **FR-PROP-02 — Historical Price Library**: Query awarded unit rates from closed POs and historical projects (indexed by region/IKK and date) to benchmark new tender estimates.
- **FR-PROP-03 — AI Price Audit & Manual Lock**: Flag unit rates deviating from BPS IKK baselines; Estimator Manual Lock protects overridden lines from bulk regional re-indexing.

## 2. Procurement Team (`PROCUREMENT`)
- **FR-PROC-01 — Interactive Excel Playground**: Upload/parse vendor `.xlsx` bid sheets in-browser with instant column mapping (`itemCode`, `unitPrice`, `qty`, `leadTimeDays`, `remarks`) and validation preview before saving.
- **FR-PROC-02 — What-If Working Sheet**: Non-destructive sandbox to normalize `INCOMPLETE_BID` gaps (plug-in average/max peer rate), test split-package awards, and flag `ABNORMALLY_LOW_BID` (`-25%`) without mutating original vendor submissions.
- **FR-PROC-03 — Adaptive BAFO Engine**: Launch `BLIND_COUNTER_OFFER` rounds by default or `RANK_ONLY_BAFO` when `>= 3` `TBE`-passed commodity vendors exist, tracking round history until lock.

## 3. External Vendor Portal (`VENDOR` on `vendor.ptssa.co.id`)
- **FR-VEND-01 — Hybrid Bidding**: Vendors can submit unit prices via structured web form, downloadable `.xlsx` template upload, or combined form + signed PDF commercial letter.
- **FR-VEND-02 — Sealed Envelope & BAFO Response**: Submissions are sealed until `bidDeadlineAt` (WIB); post-TBE, invited vendors receive time-boxed BAFO notifications and submit revised offers.
- **FR-VEND-03 — Payment & Delivery Tracker**: Real-time read-only status across `PO Issued -> BAST Verified -> 3-Way Matched -> Paid` with invoice upload and withholding/PPN breakdown.

## 4. Document Control (`DOC_CONTROL`)
- **FR-DOC-01 — `SUPERSEDED` Watermarking**: Uploading a new revision (`Rev.B`) of a drawing or specification automatically marks `Rev.A` as `SUPERSEDED` and stamps a diagonal red/slate `SUPERSEDED` watermark via `stirling-pdf`.
- **FR-DOC-02 — Tender & As-Built PDF Bundling**: Merge cover sheet, division BoQs, technical specs, and HSE certs into a single ordered PDF dossier.
- **FR-DOC-03 — BAST / Delivery Verification**: Verify uploaded site delivery notes (`Surat Jalan` / `BAST`) required for 3-Way Matching.

## 5. Legal (`LEGAL`)
- **FR-LEG-01 — Contract Risk Checklist**: Mandatory structured review (Indemnity, Liquidated Damages cap, Force Majeure, Arbitration, Payment Terms) before moving a project to `AWARDED_ACTIVE`.
- **FR-LEG-02 — Bank Guarantee Radar (`H-30 / H-14 / H-7`)**: Automated WIB countdown alerts for Bid Bonds, Performance Bonds, and Advance Payment Guarantees at 30, 14, and 7 days before expiry.

## 6. Accounting & HR (`ACCOUNTING`, `HR_ADMIN`)
- **FR-ACC-01 — 3-Way Matching Workbench**: Side-by-side comparison of `PO` vs `Verified BAST` vs `Vendor Invoice` with automatic hold on quantity/price mismatch.
- **FR-HR-01 — Manpower Project P&L**: Aggregate site-assigned payroll (`baseSalary + siteAllowance + overtimePay + BPJS`), expense claims, and attendance hours per `projectId` to compute true project labor cost vs BoQ `Upah` budget.
