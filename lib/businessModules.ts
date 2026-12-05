import type { BoqDivision } from '@prisma/client';
import type { SsaRole } from './auth';
import type { EpcNavIconKey } from '@/components/ui/EpcIcons';

export interface SsaNavModule {
  id: string;
  label: string;
  shortDesc: string;
  href: string;
  iconName: EpcNavIconKey;
  allowedRoles: SsaRole[];
  badge?: string;
}

export const SSA_ROLE_LABELS: Record<SsaRole, string> = {
  HR_ADMIN: 'HR & Central Admin',
  DIRECTOR: 'Project Director / Approver',
  ESTIMATOR: 'Proposal & Cost Control',
  PROCUREMENT: 'Procurement Lead',
  ENG_CIVIL: 'Civil & Structural Engineering',
  ENG_MECHANICAL: 'Mechanical & Piping Engineering',
  ENG_ELECTRICAL: 'Electrical & Instrumentation',
  WORKER: 'Site Field Worker',
  DOC_CONTROL: 'Document Control',
  LEGAL: 'Legal & Contracts',
  ACCOUNTING: 'Accounting & AP',
  VENDOR: 'Vendor Portal',
};

export const SSA_PORTAL_META: Record<
  SsaRole,
  { portalName: string; badge: string; focusSummary: string }
> = {
  HR_ADMIN: {
    portalName: 'Portal HR & Central Command',
    badge: 'CENTRAL',
    focusSummary: 'Pantau kelengkapan BoQ seluruh divisi, kirim reminder, merge PDF, serta kelola HR & Payroll.',
  },
  DIRECTOR: {
    portalName: 'Portal Management / Approver',
    badge: 'DOA EXECUTIVE',
    focusSummary: 'Persetujuan akhir PO bernilai >= Rp 500 Juta (DOA) & pengesahan Master BoQ proyek.',
  },
  ESTIMATOR: {
    portalName: 'Portal Proposal & Cost Control',
    badge: 'COST CONTROL',
    focusSummary: 'Kelola indeks harga regional (HSPK/IKK BPS/UMP), review override divisi & audit margin BoQ.',
  },
  PROCUREMENT: {
    portalName: 'Portal Procurement & Supply Chain',
    badge: 'SOURCING',
    focusSummary: 'Konversi Master BoQ ter-approve ke PR, bandingkan penawaran vendor & ajukan pemenang PO.',
  },
  ENG_CIVIL: {
    portalName: 'Portal Civil & Structural Engineering',
    badge: 'CIVIL / STR',
    focusSummary: 'Isi & sesuaikan BoQ Pekerjaan Sipil & Struktur Baja (WF, pondasi K-350, coating) lalu submit.',
  },
  ENG_MECHANICAL: {
    portalName: 'Portal Mechanical & Piping Engineering',
    badge: 'MECH / PIPING',
    focusSummary: 'Isi & sesuaikan BoQ Pekerjaan Mekanikal, Erection Crane & Piping lalu submit ke Central Admin.',
  },
  ENG_ELECTRICAL: {
    portalName: 'Portal Electrical & Instrumentation',
    badge: 'ELEC / E&I',
    focusSummary: 'Isi & sesuaikan BoQ Panel LVMDP, kabel power/tray & grounding lalu submit ke Central Admin.',
  },
  WORKER: {
    portalName: 'Portal Pekerja Lapangan',
    badge: 'FIELD OPS',
    focusSummary: 'Check-in absensi GPS geofence + liveness, ajukan izin/PTW & unduh slip gaji terenkripsi.',
  },
  DOC_CONTROL: { portalName: 'Portal Document Control', badge: 'DOCUMENTS', focusSummary: 'Kelola revisi dokumen, transmittal, dan verifikasi BAST.' },
  LEGAL: { portalName: 'Portal Legal', badge: 'CONTRACTS', focusSummary: 'Review kontrak dan pantau bank guarantee.' },
  ACCOUNTING: { portalName: 'Portal Accounting', badge: 'ACCOUNTS PAYABLE', focusSummary: 'Kelola invoice vendor dan proses pencocokan 3-way.' },
  VENDOR: { portalName: 'Vendor Portal', badge: 'EXTERNAL', focusSummary: 'Kelola penawaran dan dokumen vendor.' },
};

export interface BoqDivisionMeta {
  division: BoqDivision;
  assignedRole: SsaRole;
  code: string;
  label: string;
  shortLabel: string;
  description: string;
}

export const BOQ_DIVISIONS: BoqDivisionMeta[] = [
  {
    division: 'CIVIL_STRUCTURAL',
    assignedRole: 'ENG_CIVIL',
    code: 'DIV-I',
    label: 'Pekerjaan Sipil & Struktur Baja',
    shortLabel: 'Civil & Structural',
    description: 'Pondasi beton K-350, fabrikasi baja WF, HTB, sandblasting & coating.',
  },
  {
    division: 'MECHANICAL_PIPING',
    assignedRole: 'ENG_MECHANICAL',
    code: 'DIV-II',
    label: 'Pekerjaan Mekanikal & Piping',
    shortLabel: 'Mechanical & Piping',
    description: 'Erection mobile crane 50T, overhead crane 10T, & instalasi pipa proses.',
  },
  {
    division: 'ELECTRICAL_INSTRUMENT',
    assignedRole: 'ENG_ELECTRICAL',
    code: 'DIV-III',
    label: 'Pekerjaan Elektrikal & Instrumen',
    shortLabel: 'Electrical & E&I',
    description: 'Panel LVMDP, tarik kabel power/ladder tray, grounding & penerangan bay.',
  },
  {
    division: 'HSE_PRELIMINARIES',
    assignedRole: 'HR_ADMIN',
    code: 'DIV-IV',
    label: 'Preliminaries & HSE / K3',
    shortLabel: 'HSE & Preliminaries',
    description: 'Direksi keet, perlengkapan SMK3/APD, NDT inspection & dokumentasi as-built.',
  },
];

export const BOQ_DIVISION_MAP: Record<BoqDivision, BoqDivisionMeta> = {
  CIVIL_STRUCTURAL: BOQ_DIVISIONS[0],
  MECHANICAL_PIPING: BOQ_DIVISIONS[1],
  ELECTRICAL_INSTRUMENT: BOQ_DIVISIONS[2],
  HSE_PRELIMINARIES: BOQ_DIVISIONS[3],
};

export const SSA_MODULES: SsaNavModule[] = [
  { id: 'procurement-inquiries', label: 'Tender Inquiries & Bid Levelling', shortDesc: 'Vendor Excel intake, TBE/CBE, BAFO and draft PO award', href: '/dashboard/procurement/inquiries', iconName: 'EpcCraneHookIcon', allowedRoles: ['PROCUREMENT', 'HR_ADMIN', 'ESTIMATOR', 'DIRECTOR'] },
  { id: 'tenders', label: 'Tender Lifecycle', shortDesc: 'Tender pipeline, addendum deltas and inquiry dispatch', href: '/dashboard/tenders', iconName: 'EpcCraneHookIcon', allowedRoles: ['ESTIMATOR', 'DIRECTOR', 'PROCUREMENT'] },
  { id: 'doc-control', label: 'Document Control', shortDesc: 'Controlled revisions, transmittals & BAST', href: '/dashboard/doc-control', iconName: 'EpcBoqDraftingIcon', allowedRoles: ['DOC_CONTROL'] },
  { id: 'legal', label: 'Legal & Contracts', shortDesc: 'Contract reviews and bank guarantees', href: '/dashboard/legal', iconName: 'EpcPayslipVaultIcon', allowedRoles: ['LEGAL'] },
  { id: 'accounting', label: 'Accounting & AP', shortDesc: 'Vendor invoices and three-way matching', href: '/dashboard/accounting', iconName: 'EpcFinanceLedgerIcon', allowedRoles: ['ACCOUNTING'] },
  {
    id: 'overview',
    label: 'Overview',
    shortDesc: 'Division command summary, active project metrics & operational alerts',
    href: '/dashboard',
    iconName: 'EpcCommandIcon',
    allowedRoles: [
      'HR_ADMIN',
      'DIRECTOR',
      'ESTIMATOR',
      'PROCUREMENT',
      'ENG_CIVIL',
      'ENG_MECHANICAL',
      'ENG_ELECTRICAL',
      'WORKER',
    ],
  },
  {
    id: 'projects',
    label: 'Projects',
    shortDesc: 'EPC project master, regional indices & site geofence coordinates',
    href: '/dashboard/projects',
    iconName: 'EpcSteelFrameIcon',
    allowedRoles: [
      'HR_ADMIN',
      'DIRECTOR',
      'ESTIMATOR',
      'PROCUREMENT',
      'ENG_CIVIL',
      'ENG_MECHANICAL',
      'ENG_ELECTRICAL',
    ],
  },
  {
    id: 'boq',
    label: 'Multi-Division BoQ',
    shortDesc: 'Division BoQ worksheets (Material | Upah), submission tracker & full PDF merge',
    href: '/dashboard/boq',
    iconName: 'EpcBoqDraftingIcon',
    allowedRoles: [
      'HR_ADMIN',
      'DIRECTOR',
      'ESTIMATOR',
      'PROCUREMENT',
      'ENG_CIVIL',
      'ENG_MECHANICAL',
      'ENG_ELECTRICAL',
    ],
    badge: '4 DIV',
  },
  {
    id: 'procurement',
    label: 'Procurement & DOA',
    shortDesc: 'BoQ-to-PR handoff, vendor comparison matrix & 2-stage DOA PO approval',
    href: '/dashboard/procurement',
    iconName: 'EpcCraneHookIcon',
    allowedRoles: [
      'HR_ADMIN',
      'DIRECTOR',
      'PROCUREMENT',
      'ESTIMATOR',
      'ENG_CIVIL',
      'ENG_MECHANICAL',
      'ENG_ELECTRICAL',
    ],
  },
  {
    id: 'suppliers',
    label: 'Suppliers',
    shortDesc: 'Qualified steel mills, bolt fabricators & heavy crane vendors',
    href: '/dashboard/suppliers',
    iconName: 'EpcFabricationPlantIcon',
    allowedRoles: ['HR_ADMIN', 'DIRECTOR', 'PROCUREMENT'],
  },
  {
    id: 'attendance',
    label: 'Attendance',
    shortDesc: 'Cross-division presence monitor & HSE roster',
    href: '/dashboard/attendance',
    iconName: 'EpcAttendanceRosterIcon',
    allowedRoles: ['HR_ADMIN'],
    badge: 'MONITOR',
  },
  {
    id: 'absence',
    label: 'Absence',
    shortDesc: 'GPS geofence & face liveness check-in',
    href: '/dashboard/absence',
    iconName: 'EpcSiteGateIcon',
    allowedRoles: [
      'HR_ADMIN',
      'DIRECTOR',
      'ESTIMATOR',
      'PROCUREMENT',
      'ENG_CIVIL',
      'ENG_MECHANICAL',
      'ENG_ELECTRICAL',
      'WORKER',
    ],
    badge: 'GPS',
  },
  {
    id: 'employees',
    label: 'Employees & HSE',
    shortDesc: 'Workforce master, HSE certification expiry & Permit-to-Work approvals',
    href: '/dashboard/employees',
    iconName: 'EpcHardHatIcon',
    allowedRoles: ['HR_ADMIN', 'DIRECTOR'],
  },
  {
    id: 'payroll',
    label: 'Payroll & Slips',
    shortDesc: 'Monthly payroll run & password-protected Stirling-PDF payslips',
    href: '/dashboard/payroll',
    iconName: 'EpcPayslipVaultIcon',
    allowedRoles: ['HR_ADMIN', 'WORKER'],
  },
  {
    id: 'finance',
    label: 'My Finance',
    shortDesc: 'Personal YTD income, MTD projection, payslip PDF & expense reimbursements',
    href: '/dashboard/finance',
    iconName: 'EpcFinanceLedgerIcon',
    allowedRoles: [
      'HR_ADMIN',
      'DIRECTOR',
      'ESTIMATOR',
      'PROCUREMENT',
      'ENG_CIVIL',
      'ENG_MECHANICAL',
      'ENG_ELECTRICAL',
      'WORKER',
    ],
    badge: 'YTD',
  },
  {
    id: 'audit',
    label: 'Webhook & AI Audit',
    shortDesc: 'Transactional outbox, n8n AI HITL approvals & immutable audit log',
    href: '/dashboard/audit',
    iconName: 'EpcRelayAuditIcon',
    allowedRoles: ['HR_ADMIN', 'DIRECTOR', 'ESTIMATOR'],
    badge: 'HITL',
  },
];

export function getModulesForRole(role: SsaRole): SsaNavModule[] {
  return SSA_MODULES.filter((mod) => mod.allowedRoles.includes(role));
}
