# PT SSA EPC Operations Portal — 4-Layer Frontend Architecture

This repository follows a strict **4-layer modular frontend architecture** designed for readability, team onboarding, and future microservice extraction.

## 1. `components/ui/` — Shared Domain-Agnostic UI Primitives
Contains **only** generic, reusable design-system primitives styled with the locked 60/30/10 Industrial EPC palette (`#F3F6F4` canvas, `#FF9A00` amber, `#FF5A22` orange, `#14171A` ink):
- `Alert`, `Badge`, `BrandLogo`, `Button`, `Card`, `DataTable` (`Table`, `TableContainer`), `EpcIcons`, `ExecutiveComboChart`, `FormControls` (`Field`, `Input`, `Select`, `Textarea`), `Modal`, `PageHeader`, `StatCard`, `Tabs`.
- **Rule:** Never place BoQ, HR, Procurement, or Attendance business logic inside `components/ui/`.

## 2. `portals/` — 8 Role-Scoped Division Portals
Each EPC division has its own isolated folder under `portals/` with a `*Portal.tsx` entry point and a dedicated `components/` subfolder for division-specific overview widgets:
- `portals/PortalRouter.tsx` — Routes the authenticated user's role to their division portal.
- `portals/shared/` — `PortalOverviewShell.tsx`, `EngineeringDivisionHighlight.tsx`, and `ProjectBudgetAbsorptionChart.tsx`.
- `portals/hr-admin/` (`HrAdminPortal.tsx` + `components/HrCommandWidgets.tsx`)
- `portals/director/` (`DirectorPortal.tsx` + `components/DirectorDoaWidgets.tsx`)
- `portals/estimator/` (`EstimatorPortal.tsx` + `components/EstimatorPricingWidgets.tsx`)
- `portals/procurement/` (`ProcurementPortal.tsx` + `components/ProcurementPipelineWidgets.tsx`)
- `portals/civil/` (`CivilEngineeringPortal.tsx` + `components/CivilBoqFocusCard.tsx`)
- `portals/mechanical/` (`MechanicalEngineeringPortal.tsx` + `components/MechanicalBoqFocusCard.tsx`)
- `portals/electrical/` (`ElectricalEngineeringPortal.tsx` + `components/ElectricalBoqFocusCard.tsx`)
- `portals/worker/` (`SiteWorkerPortal.tsx` + `components/WorkerFieldWidgets.tsx`)

## 3. `features/` — 11 Menu Features (Orchestrator + Local `components/`)
Every menu route has a feature module (`<Name>Page.tsx`) that owns page-level state and API orchestration, plus a dedicated `components/` subfolder for its tables, forms, filters, and modals (and `types.ts` where shared across sub-components):
- `features/auth/` (`LoginPage.tsx` + `components/DemoPortalGrid.tsx`)
- `features/absence/` (`AbsencePage.tsx` + `components/AttendanceIframeHost.tsx`, `PersonalAbsenceHistory.tsx`)
- `features/attendance/` (`AttendanceMonitorPage.tsx` + `components/DivisionProgressStrip.tsx`, `AttendanceFilterBar.tsx`, `AttendanceRosterTable.tsx`, `PhotoPreviewModal.tsx`, `MonthlyRecapTab.tsx`, `AttendanceLocationsTab.tsx`, `LocationMapPicker.tsx`, `AttendanceCorrectionsTab.tsx`)
- `features/audit/` (`AuditPage.tsx` + `components/HitlQueueTab.tsx`, `WebhookOutboxTab.tsx`, `EmailDispatchTab.tsx`, `SystemAuditTrailTab.tsx`)
- `features/boq/` (`BoqPage.tsx` + `components/RegionalBpsBar.tsx`, `DivisionTrackerCards.tsx`, `RabRecapitulationCard.tsx`, `BoqWorksheetTable.tsx`, `BoqItemForm.tsx`, `BoqRevisionModal.tsx`, `BoqExcelModal.tsx`, `BoqRevisionDiffModal.tsx`, `BoqConvertPrModal.tsx`)
- `features/employees/` (`EmployeesPage.tsx` + `components/ManpowerHseTab.tsx`, `HrDocumentsTab.tsx`, `DocumentReviewModal.tsx`, `EmailPreviewModal.tsx`, `EmployeeFormModal.tsx`, `DocumentSubmitModal.tsx`)
- `features/finance/` (`MyFinancePage.tsx` + `components/YtdIncomeCards.tsx`, `MonthlyEarningsChart.tsx`, `MonthlyPayslipLedger.tsx`, `TaxBpjsSummaryCard.tsx`, `ExpenseClaimsTab.tsx`)
- `features/payroll/` (`PayrollPage.tsx` + `components/PayrollRunForm.tsx`, `PayslipTable.tsx`)
- `features/procurement/` (`ProcurementPage.tsx` + `components/PrSummaryCard.tsx`, `VendorMatrixTable.tsx`, `AddQuoteModal.tsx`, `DoaApprovalModal.tsx`)
- `features/projects/` (`ProjectsPage.tsx` + `components/ProjectCard.tsx`, `ProjectFormModal.tsx`)
- `features/suppliers/` (`SuppliersPage.tsx` + `components/SupplierTable.tsx`, `SupplierFormModal.tsx`)

## 4. `app/` — Thin Next.js App Router Wrappers
Files under `app/(auth)/login/page.tsx` and `app/dashboard/**/page.tsx` are thin ~3-line wrappers that import and render the corresponding component from `portals/` or `features/`. All backend API handlers remain in `app/api/**`.
