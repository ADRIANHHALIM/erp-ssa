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
  attendanceStatus: 'PRESENT' | 'NOT_YET';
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
  byDivision: DivisionSummary[];
  roster: RosterRow[];
  projects: { id: string; code: string; name: string }[];
}
