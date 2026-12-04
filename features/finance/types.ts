export interface FinanceEmployeeProfile {
  id: string;
  nik: string;
  fullName: string;
  division: string;
  jobTitle: string;
  baseSalary: number;
  assignedProjectCode: string;
  bankAccountMasked: string;
}

export interface FinanceYtdSummary {
  totalGross: number;
  totalNet: number;
  totalSiteAllowance: number;
  totalOvertimePay: number;
  totalReimbursementsPaid: number;
  totalBpjsKesehatan: number;
  totalBpjsTk: number;
  totalPph21: number;
  totalAttendanceDeduction: number;
  totalPresentDays: number;
  totalOvertimeHours: number;
  monthsPaid: number;
}

export interface CurrentMonthProjection {
  period: string;
  workingDaysElapsed: number;
  presentDays: number;
  lateDays: number;
  lateMinutes?: number;
  absentDays: number;
  overtimeHours: number;
  projectedSiteAllowance: number;
  projectedOvertimePay: number;
  projectedDeduction: number;
  projectedGross: number;
  projectedNetSalary: number;
  pendingReimbursements: number;
}

export interface MonthlyFinanceRow {
  payslipId: string;
  period: string;
  runStatus: string;
  dispatchStatus: string;
  baseSalary: number;
  presentDays: number;
  lateDays: number;
  lateMinutes?: number;
  absentDays: number;
  approvedLeaveDays: number;
  overtimeHours: number;
  attendanceAllowance: number;
  overtimePay: number;
  attendanceDeduction: number;
  reimbursementsPaid: number;
  bpjsKesehatan: number;
  bpjsTk: number;
  pph21: number;
  grossSalary: number;
  deductions: number;
  netSalary: number;
}

export interface ExpenseClaimRow {
  id: string;
  claimNumber: string;
  category: string;
  period: string;
  expenseDate: string;
  amount: number;
  description: string;
  receiptRef: string | null;
  status: 'PENDING' | 'APPROVED' | 'PAID' | 'REJECTED';
  reviewNotes: string | null;
  employee?: { id: string; nik: string; fullName: string; division: string };
  project?: { id: string; code: string; name: string } | null;
  reviewedBy?: { fullName: string } | null;
}

export interface AnnualTaxPreview {
  taxYear: string;
  brutoYtd: number;
  iuranBpjsYtd: number;
  pph21Ytd: number;
  takeHomeNetYtd: number;
}

export interface MyFinanceSummaryResponse {
  employee: FinanceEmployeeProfile;
  ytd: FinanceYtdSummary;
  currentMonthProjection: CurrentMonthProjection;
  monthlyHistory: MonthlyFinanceRow[];
  expenseClaims: ExpenseClaimRow[];
  annualTaxPreview: AnnualTaxPreview;
}
