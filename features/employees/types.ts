export interface EmployeeRow {
  id: string;
  nik: string;
  fullName: string;
  division: string;
  jobTitle: string;
  assignedProjectId: string | null;
  baseSalary: number;
  email: string | null;
  hseCertName: string | null;
  hseCertExpiry: string | null;
  hseStatus: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'NONE';
  faceEnrolled?: boolean;
  assignedProject: { id: string; code: string; name: string } | null;
}

export type LeaveTypeOption =
  | 'ANNUAL'
  | 'SICK'
  | 'PERMIT_TO_WORK'
  | 'SITE_ASSIGNMENT'
  | 'HSE_CLEARANCE';

export interface LeaveRow {
  id: string;
  leaveType: LeaveTypeOption;
  startDate: string;
  endDate: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  aiRecommendation: string | null;
  documentNumber: string | null;
  recipientEmail: string | null;
  verificationCode: string | null;
  reviewNotes: string | null;
  emailStatus: string;
  emailSentAt: string | null;
  employee: { id: string; nik: string; fullName: string; jobTitle: string; email: string | null };
  project: { id: string; code: string; name: string };
}

export interface EmployeeFormValues {
  nik: string;
  fullName: string;
  division: string;
  jobTitle: string;
  assignedProjectId: string;
  baseSalary: string;
  birthDate: string;
  hseCertName: string;
  hseCertExpiry: string;
}

export interface LeaveFormValues {
  employeeId: string;
  projectId: string;
  leaveType: LeaveTypeOption;
  startDate: string;
  endDate: string;
  reason: string;
  recipientEmail: string;
}
