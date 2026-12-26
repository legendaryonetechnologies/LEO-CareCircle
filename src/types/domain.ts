export type RoleKey =
  | 'director'
  | 'coordinator'
  | 'support_worker'
  | 'facilitator'
  | 'family_liaison';

export interface StaffMember {
  id: string;
  refCode: string;
  name: string;
  role: RoleKey;
  roleLabel: string;
  branchId: string;
  phone: string;
  email: string;
  shiftDefault: ShiftType;
  active: boolean;
}

export interface Branch {
  id: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  rooms: string[];
}

export type AgeBand =
  | 'Early Years (4–6)'
  | 'Junior (7–11)'
  | 'Youth (12–16)'
  | 'Young Adult (17–21)';

export type ConsentStatus =
  | 'Signed (Demo)'
  | 'Pending Review'
  | 'Renewal Due'
  | 'Withdrawn';

export type ParticipantStatus = 'Active' | 'Onboarding' | 'On Hold' | 'Archived';

export type ProgrammeStatus = 'Active' | 'Draft' | 'Full' | 'Archived';

export type SupportRecordStatus =
  | 'Draft'
  | 'Active'
  | 'Pending Review'
  | 'Reviewed'
  | 'Archived';

export type AttendanceValue =
  | 'Present'
  | 'Absent'
  | 'Excused'
  | 'Late'
  | 'Scheduled';

export type AttendanceRecordStatus =
  | 'Open'
  | 'Completed'
  | 'Exception'
  | 'Reversed';

export type ShiftType =
  | 'Morning (08:30–13:00)'
  | 'Afternoon (13:00–17:30)'
  | 'Full Day (08:30–17:00)';

export type ObservationReviewStatus =
  | 'Draft'
  | 'Pending Review'
  | 'Approved (Demo)'
  | 'Returned for Edit'
  | 'Acknowledged (Demo)'
  | 'Archived';

export type InvoiceStatus =
  | 'Draft'
  | 'Posted'
  | 'Partially Paid'
  | 'Paid'
  | 'Overdue'
  | 'Voided'
  | 'Reversed';

export interface RevisionEntry {
  version: number;
  changedAt: string;
  changedBy: string;
  summary: string;
  snapshot?: Record<string, string | number | boolean | null>;
}

export interface Participant {
  id: string;
  refCode: string;
  alias: string;
  ageBand: AgeBand;
  guardianAlias: string;
  guardianPhone: string;
  supportPreferenceNote: string;
  communicationPreference: string;
  consentRecord: ConsentStatus;
  consentExpiryDate: string;
  enrolmentDate: string;
  branchId: string;
  feePlanId: string;
  status: ParticipantStatus;
  tags: string[];
  notes: string;
  revisions: RevisionEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface Programme {
  id: string;
  refCode: string;
  name: string;
  category: string;
  durationMinutes: number;
  groupCapacity: number;
  location: string;
  branchId: string;
  staffRoleRequired: string;
  daysOfWeek: string[];
  startTime: string;
  endTime: string;
  scheduleSummary: string;
  materialsNote: string;
  leadStaffId: string;
  status: ProgrammeStatus;
  revisions: RevisionEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface SupportRecord {
  id: string;
  refCode: string;
  participantId: string;
  goalLabel: string;
  preference: string;
  agreedActivityId: string;
  reviewDate: string;
  responsibleUserId: string;
  status: SupportRecordStatus;
  staffNotes: string;
  reviewComment?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  revisions: RevisionEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string;
  refCode: string;
  participantId: string;
  programmeId: string;
  date: string;
  checkInTime: string;
  checkOutTime: string;
  attendance: AttendanceValue;
  supportWorkerId: string;
  shift: ShiftType;
  room: string;
  handoverNote: string;
  status: AttendanceRecordStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ObservationUpdate {
  id: string;
  refCode: string;
  participantId: string;
  date: string;
  observationNote: string;
  programmeId: string;
  staffId: string;
  draftUpdateDate: string;
  draftUpdateMessage: string;
  reviewStatus: ObservationReviewStatus;
  acknowledgementNote: string;
  reviewedBy?: string;
  reviewedAt?: string;
  revisions: RevisionEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentEntry {
  id: string;
  refCode: string;
  date: string;
  amount: number;
  method: 'Bank Transfer (Demo)' | 'UPI (Demo)' | 'Cash (Demo)' | 'Cheque (Demo)';
  note: string;
  recordedBy: string;
  reversed?: boolean;
}

export interface FeeInvoice {
  id: string;
  refCode: string;
  participantId: string;
  feePlanId: string;
  planName: string;
  feeCycleLabel: string;
  feeCycleNumber: number;
  baseCharge: number;
  additionalCharges: number;
  discountAmount: number;
  totalCharge: number;
  paidAmount: number;
  balance: number;
  attendancePeriod: string;
  sessionsRecorded: number;
  programmeUtilisationPct: number;
  dueDate: string;
  status: InvoiceStatus;
  notes: string;
  payments: PaymentEntry[];
  revisions: RevisionEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface FeePlan {
  id: string;
  name: string;
  cycleAmount: number;
  billingUnit: string;
  includedSessions: number;
  description: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  actorRole: RoleKey;
  module:
    | 'participants'
    | 'programmes'
    | 'support'
    | 'attendance'
    | 'observations'
    | 'fees'
    | 'settings'
    | 'system';
  action: string;
  entityRef: string;
  entityId?: string;
  summary: string;
}

export interface NumberingConfig {
  participantPrefix: string;
  programmePrefix: string;
  supportPrefix: string;
  attendancePrefix: string;
  observationPrefix: string;
  invoicePrefix: string;
  paymentPrefix: string;
}

export interface BusinessSettings {
  centreName: string;
  legalEntityLabel: string;
  tagline: string;
  website: string;
  email: string;
  phone: string;
  address: string;
  currency: string;
  locale: string;
  dateFormat: string;
  workingHours: string;
  defaultSessionCapacity: number;
  requireReviewBeforeFamilyUpdate: boolean;
  flagShiftOverlap: boolean;
  flagCapacityExceeded: boolean;
  printFooterNote: string;
  theme: 'light' | 'dark';
  activeRole: RoleKey;
  activeBranchFilter: string;
  numbering: NumberingConfig;
  dictionaries: {
    ageBands: string[];
    programmeCategories: string[];
    communicationPreferences: string[];
    goalLabels: string[];
  };
  notifications: {
    capacityAlerts: boolean;
    overdueFeeReminders: boolean;
    pendingReviewDigest: boolean;
    consentRenewalWarningDays: number;
  };
}

export interface CareCircleDatabase {
  schemaVersion: number;
  lastSavedAt: string;
  settings: BusinessSettings;
  branches: Branch[];
  staff: StaffMember[];
  feePlans: FeePlan[];
  participants: Participant[];
  programmes: Programme[];
  supportRecords: SupportRecord[];
  attendance: AttendanceRecord[];
  observations: ObservationUpdate[];
  invoices: FeeInvoice[];
  activityLog: ActivityLogEntry[];
}
