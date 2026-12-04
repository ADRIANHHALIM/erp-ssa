export interface DivisionSummary {
  division: string;
  total: number;
  present: number;
  notYet: number;
  hseWarning: number;
}

export interface RosterRow {
  employeeId: string;
  nik: string;
  fullName: string;
  division: string;
  jobTitle: string;
  assignedProject: { id: string; code: string; name: string } | null;
  hseCertName: string | null;
  hseCertExpiry: string | null;
  hseStatus: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED';
  hasHseWarning: boolean;
  attendanceStatus: 'PRESENT' | 'ON_LEAVE' | 'NOT_YET';
  leaveType?: string | null;
  onLeaveOrPtw?: boolean;
  workedMinutesSoFar?: number;
  missingClockOut?: boolean;
  hasCheckedIn: boolean;
  hasCheckedOut: boolean;
  checkInAt: string | null;
  checkOutAt: string | null;
  latestLog: {
    id: string;
    type: 'CLOCK_IN' | 'CLOCK_OUT';
    serverTimestamp: string;
    distanceM: number;
    withinGeofence: boolean;
    livenessScore: number;
    shiftStatus?: string;
    lateMinutes?: number;
    overtimeMinutes?: number;
    anomalyFlags?: string[];
    locationName?: string | null;
    hseWarning: boolean;
    photoUrl: string | null;
    project: { id: string; code: string; name: string };
  } | null;
}

export interface MonitorResponse {
  summary: {
    date: string;
    totalEmployees: number;
    presentCount: number;
    notYetCount: number;
    hseWarningCount: number;
    attendanceRatePct: number;
  };
  serverTime?: {
    wibDate: string;
    wibTime: string;
    isHoliday: boolean;
    holidayName: string | null;
    isWeekend: boolean;
  };
  byDivision: DivisionSummary[];
  roster: RosterRow[];
  projects: { id: string; code: string; name: string }[];
}

export interface AttendanceLocationItem {
  id: string;
  code: string;
  name: string;
  address: string | null;
  projectId: string | null;
  latitude: number;
  longitude: number;
  radiusM: number;
  shiftStart: string;
  shiftEnd: string;
  lateToleranceM: number;
  hseGatePolicy?: string;
  isActive: boolean;
  project?: { id: string; code: string; name: string } | null;
}

export interface AttendanceCorrectionItem {
  id: string;
  workDate: string;
  correctionType: string;
  requestedOvertimeMinutes: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewNotes: string | null;
  createdAt: string;
  employee: { id: string; nik: string; fullName: string; division: string };
  project: { id: string; code: string; name: string } | null;
  location: { id: string; code: string; name: string } | null;
  reviewedBy?: { id: string; fullName: string } | null;
}

export interface MonthlyRecapRow {
  employeeId: string;
  nik: string;
  fullName: string;
  division: string;
  jobTitle: string;
  baseSalary: number;
  workingDaysElapsed: number;
  presentDays: number;
  completePairs: number;
  missingClockOutDays: number;
  lateDays: number;
  totalLateMinutes: number;
  totalWorkedHours: number;
  overtimeHours: number;
  approvedLeaveDays: number;
  absentDays: number;
  anomalyCount: number;
  estimatedSiteAllowance: number;
  estimatedOvertimePay: number;
  estimatedDeduction: number;
}
