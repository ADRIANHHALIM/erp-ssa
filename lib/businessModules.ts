import type { SsaRole } from './auth';

export interface SsaNavModule {
  id: string;
  label: string;
  shortDesc: string;
  href: string;
  iconName: string;
  allowedRoles: SsaRole[];
  badge?: string;
}

export const SSA_ROLE_LABELS: Record<SsaRole, string> = {
  HR_ADMIN: 'HR & Central Admin',
  ESTIMATOR: 'Structural Estimator',
  PROCUREMENT: 'Procurement Lead',
  ENGINEER: 'Site Engineer',
  WORKER: 'Field Worker',
};

export const SSA_MODULES: SsaNavModule[] = [
  {
    id: 'overview',
    label: 'Overview',
    shortDesc: 'Active project status, division summary & operational alerts',
    href: '/dashboard',
    iconName: 'LayoutDashboard',
    allowedRoles: ['HR_ADMIN', 'ESTIMATOR', 'PROCUREMENT', 'ENGINEER', 'WORKER'],
  },
  {
    id: 'projects',
    label: 'Projects',
    shortDesc: 'EPC project master, regional indices & site geofence coordinates',
    href: '/dashboard/projects',
    iconName: 'FolderKanban',
    allowedRoles: ['HR_ADMIN', 'ESTIMATOR', 'PROCUREMENT', 'ENGINEER'],
  },
  {
    id: 'boq',
    label: 'BoQ & Pricing',
    shortDesc: 'Structural BoQ builder, regional price matrix & mobilization costing',
    href: '/dashboard/boq',
    iconName: 'Calculator',
    allowedRoles: ['HR_ADMIN', 'ESTIMATOR', 'ENGINEER'],
    badge: 'EPC',
  },
  {
    id: 'procurement',
    label: 'Procurement',
    shortDesc: 'BoQ-to-PR handoff, RFQ bidding & vendor quote comparison',
    href: '/dashboard/procurement',
    iconName: 'ClipboardList',
    allowedRoles: ['HR_ADMIN', 'PROCUREMENT', 'ESTIMATOR'],
  },
  {
    id: 'suppliers',
    label: 'Suppliers',
    shortDesc: 'Qualified steel mills, bolt fabricators & heavy crane vendors',
    href: '/dashboard/suppliers',
    iconName: 'Truck',
    allowedRoles: ['HR_ADMIN', 'PROCUREMENT'],
  },
  {
    id: 'attendance',
    label: 'Attendance',
    shortDesc: 'GPS geofence & face liveness check-in bridge',
    href: '/dashboard/attendance',
    iconName: 'MapPin',
    allowedRoles: ['HR_ADMIN', 'ESTIMATOR', 'PROCUREMENT', 'ENGINEER', 'WORKER'],
    badge: 'GPS',
  },
  {
    id: 'employees',
    label: 'Employees & HSE',
    shortDesc: 'Workforce master, HSE certification expiry & leave approvals',
    href: '/dashboard/employees',
    iconName: 'Users',
    allowedRoles: ['HR_ADMIN', 'ENGINEER'],
  },
  {
    id: 'payroll',
    label: 'Payroll & Slips',
    shortDesc: 'Monthly payroll run & password-protected Stirling-PDF payslips',
    href: '/dashboard/payroll',
    iconName: 'Wallet',
    allowedRoles: ['HR_ADMIN', 'WORKER'],
  },
  {
    id: 'audit',
    label: 'Webhook & AI Audit',
    shortDesc: 'Transactional outbox, n8n AI HITL approvals & immutable audit log',
    href: '/dashboard/audit',
    iconName: 'ShieldCheck',
    allowedRoles: ['HR_ADMIN', 'ESTIMATOR', 'PROCUREMENT', 'ENGINEER'],
    badge: 'HITL',
  },
];

export function getModulesForRole(role: SsaRole): SsaNavModule[] {
  return SSA_MODULES.filter((mod) => mod.allowedRoles.includes(role));
}
