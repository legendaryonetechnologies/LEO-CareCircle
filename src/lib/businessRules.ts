import { z } from 'zod';
import type {
  AttendanceRecord,
  CareCircleDatabase,
  FeeInvoice,
  PaymentEntry,
  Programme,
} from '@/types/domain';
import { roundCurrency } from '@/lib/utils';

export const participantSchema = z.object({
  alias: z.string().trim().min(2, 'Participant alias must be at least 2 characters'),
  ageBand: z.string().trim().min(1, 'Age band is required'),
  guardianAlias: z.string().trim().min(2, 'Guardian/contact alias is required'),
  guardianPhone: z
    .string()
    .trim()
    .min(8, 'Enter a valid fictional contact number'),
  supportPreferenceNote: z
    .string()
    .trim()
    .min(4, 'Add a brief support preference note'),
  communicationPreference: z
    .string()
    .trim()
    .min(1, 'Communication preference is required'),
  consentRecord: z.enum([
    'Signed (Demo)',
    'Pending Review',
    'Renewal Due',
    'Withdrawn',
  ]),
  consentExpiryDate: z.string().trim().min(1, 'Consent review date is required'),
  enrolmentDate: z.string().trim().min(1, 'Enrolment date is required'),
  branchId: z.string().trim().min(1, 'Branch is required'),
  feePlanId: z.string().trim().min(1, 'Fee plan is required'),
  status: z.enum(['Active', 'Onboarding', 'On Hold', 'Archived']),
});

export const programmeSchema = z.object({
  name: z.string().trim().min(2, 'Activity name is required'),
  category: z.string().trim().min(1, 'Category is required'),
  durationMinutes: z.coerce
    .number()
    .min(15, 'Minimum 15 minutes')
    .max(360, 'Maximum 360 minutes'),
  groupCapacity: z.coerce
    .number()
    .int('Whole number required')
    .min(1, 'Capacity must be at least 1')
    .max(40, 'Maximum 40 participants'),
  location: z.string().trim().min(1, 'Location / room is required'),
  branchId: z.string().trim().min(1, 'Branch is required'),
  staffRoleRequired: z.string().trim().min(1, 'Staff role is required'),
  daysOfWeek: z.array(z.string()).min(1, 'Select at least one day'),
  startTime: z.string().trim().min(1, 'Start time is required'),
  endTime: z.string().trim().min(1, 'End time is required'),
  materialsNote: z.string().trim().optional(),
  leadStaffId: z.string().trim().min(1, 'Lead staff member is required'),
  status: z.enum(['Active', 'Draft', 'Full', 'Archived']),
});

export const supportRecordSchema = z.object({
  participantId: z.string().trim().min(1, 'Participant is required'),
  goalLabel: z.string().trim().min(1, 'Goal label is required'),
  preference: z.string().trim().min(2, 'Preference is required'),
  agreedActivityId: z.string().trim().min(1, 'Agreed activity is required'),
  reviewDate: z.string().trim().min(1, 'Review date is required'),
  responsibleUserId: z.string().trim().min(1, 'Responsible staff is required'),
  status: z.enum(['Draft', 'Active', 'Pending Review', 'Reviewed', 'Archived']),
  staffNotes: z.string().trim().min(4, 'Add brief staff-entered context'),
});

export const attendanceSchema = z.object({
  participantId: z.string().trim().min(1, 'Participant is required'),
  programmeId: z.string().trim().min(1, 'Session / programme is required'),
  date: z.string().trim().min(1, 'Date is required'),
  checkInTime: z.string().trim().optional(),
  checkOutTime: z.string().trim().optional(),
  attendance: z.enum(['Present', 'Absent', 'Excused', 'Late', 'Scheduled']),
  supportWorkerId: z.string().trim().min(1, 'Support worker is required'),
  shift: z.enum([
    'Morning (08:30–13:00)',
    'Afternoon (13:00–17:30)',
    'Full Day (08:30–17:00)',
  ]),
  room: z.string().trim().min(1, 'Room is required'),
  handoverNote: z.string().trim().optional(),
});

export const observationSchema = z.object({
  participantId: z.string().trim().min(1, 'Participant is required'),
  date: z.string().trim().min(1, 'Observation date is required'),
  programmeId: z.string().trim().min(1, 'Activity is required'),
  staffId: z.string().trim().min(1, 'Staff member is required'),
  observationNote: z.string().trim().min(8, 'Enter a brief factual observation'),
  draftUpdateDate: z.string().trim().min(1, 'Draft update date is required'),
  draftUpdateMessage: z.string().trim().min(8, 'Enter a draft family update message'),
  reviewStatus: z.enum([
    'Draft',
    'Pending Review',
    'Approved (Demo)',
    'Returned for Edit',
    'Acknowledged (Demo)',
    'Archived',
  ]),
  acknowledgementNote: z.string().trim().optional(),
});

export const invoiceSchema = z.object({
  participantId: z.string().trim().min(1, 'Participant is required'),
  feePlanId: z.string().trim().min(1, 'Fee plan is required'),
  feeCycleLabel: z.string().trim().min(2, 'Fee cycle label is required'),
  feeCycleNumber: z.coerce.number().int().min(1, 'Cycle number must be >= 1'),
  baseCharge: z.coerce.number().min(0, 'Base charge cannot be negative'),
  additionalCharges: z.coerce.number().min(0, 'Additional charges cannot be negative'),
  discountAmount: z.coerce.number().min(0, 'Discount cannot be negative'),
  attendancePeriod: z.string().trim().min(2, 'Attendance period is required'),
  sessionsRecorded: z.coerce.number().int().min(0),
  programmeUtilisationPct: z.coerce.number().min(0).max(100),
  dueDate: z.string().trim().min(1, 'Due date is required'),
  notes: z.string().trim().optional(),
});

/** Deterministic invoice arithmetic — never diverges from linked payment entries. */
export function computeInvoiceTotals(
  baseCharge: number,
  additionalCharges: number,
  discountAmount: number,
  payments: PaymentEntry[]
): { totalCharge: number; paidAmount: number; balance: number } {
  const safeBase = Math.max(0, roundCurrency(baseCharge));
  const safeAdd = Math.max(0, roundCurrency(additionalCharges));
  const safeDiscount = Math.min(safeBase + safeAdd, Math.max(0, roundCurrency(discountAmount)));
  const totalCharge = roundCurrency(safeBase + safeAdd - safeDiscount);
  const paidAmount = roundCurrency(
    payments
      .filter((p) => !p.reversed)
      .reduce((sum, p) => sum + Math.max(0, roundCurrency(p.amount)), 0)
  );
  const balance = roundCurrency(Math.max(0, totalCharge - paidAmount));
  return { totalCharge, paidAmount, balance };
}

export function deriveInvoiceStatus(
  invoice: Pick<FeeInvoice, 'status' | 'totalCharge' | 'paidAmount' | 'balance' | 'dueDate'>,
  todayISO: string
): FeeInvoice['status'] {
  if (invoice.status === 'Voided' || invoice.status === 'Reversed' || invoice.status === 'Draft') {
    return invoice.status;
  }
  if (invoice.totalCharge > 0 && invoice.balance <= 0) return 'Paid';
  if (invoice.paidAmount > 0 && invoice.balance > 0) {
    return invoice.dueDate < todayISO ? 'Overdue' : 'Partially Paid';
  }
  if (invoice.dueDate < todayISO && invoice.balance > 0) return 'Overdue';
  return 'Posted';
}

export interface ScheduleConflict {
  type: 'duplicate_participant' | 'capacity_exceeded' | 'staff_overlap' | 'room_overlap';
  severity: 'error' | 'warning';
  message: string;
}

/** Deterministic overlap and capacity checks for Attendance & Staff Roster. */
export function checkAttendanceConflicts(
  candidate: Omit<AttendanceRecord, 'id' | 'refCode' | 'createdAt' | 'updatedAt' | 'status'>,
  existing: AttendanceRecord[],
  programmes: Programme[],
  excludeId?: string
): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  const activeRecords = existing.filter(
    (r) => r.id !== excludeId && r.status !== 'Reversed' && r.date === candidate.date
  );

  // 1. Duplicate participant check-in for same programme & date
  const dup = activeRecords.find(
    (r) =>
      r.participantId === candidate.participantId &&
      r.programmeId === candidate.programmeId
  );
  if (dup) {
    conflicts.push({
      type: 'duplicate_participant',
      severity: 'error',
      message: `Participant is already logged for this session on ${candidate.date} (${dup.refCode}).`,
    });
  }

  // 2. Group capacity check
  const prog = programmes.find((p) => p.id === candidate.programmeId);
  if (prog && (candidate.attendance === 'Present' || candidate.attendance === 'Late' || candidate.attendance === 'Scheduled')) {
    const enrolledInSession = activeRecords.filter(
      (r) =>
        r.programmeId === candidate.programmeId &&
        (r.attendance === 'Present' || r.attendance === 'Late' || r.attendance === 'Scheduled')
    ).length;
    if (enrolledInSession + 1 > prog.groupCapacity) {
      conflicts.push({
        type: 'capacity_exceeded',
        severity: 'warning',
        message: `Session "${prog.name}" exceeds configured capacity (${enrolledInSession + 1}/${prog.groupCapacity}).`,
      });
    }
  }

  // 3. Support worker double-booked in different room same shift/date
  const staffConflict = activeRecords.find(
    (r) =>
      r.supportWorkerId === candidate.supportWorkerId &&
      r.shift === candidate.shift &&
      r.room !== candidate.room
  );
  if (staffConflict) {
    conflicts.push({
      type: 'staff_overlap',
      severity: 'warning',
      message: `Support worker is already assigned to ${staffConflict.room} during ${candidate.shift} on ${candidate.date}.`,
    });
  }

  return conflicts;
}

export function shiftsOverlap(a: AttendanceRecord['shift'], b: AttendanceRecord['shift']): boolean {
  if (a === b) return true;
  if (a === 'Full Day (08:30–17:00)' || b === 'Full Day (08:30–17:00)') return true;
  return false;
}

/** Validates an imported JSON backup database before restoring. */
export function validateDatabaseBackup(raw: unknown): {
  valid: boolean;
  errors: string[];
  data?: CareCircleDatabase;
} {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Backup file must be a JSON object.'] };
  }
  const obj = raw as Partial<CareCircleDatabase>;
  const requiredArrays: (keyof CareCircleDatabase)[] = [
    'branches',
    'staff',
    'feePlans',
    'participants',
    'programmes',
    'supportRecords',
    'attendance',
    'observations',
    'invoices',
    'activityLog',
  ];
  for (const key of requiredArrays) {
    if (!Array.isArray(obj[key])) {
      errors.push(`Missing or invalid collection: "${String(key)}".`);
    }
  }
  if (!obj.settings || typeof obj.settings !== 'object') {
    errors.push('Missing settings configuration object.');
  }
  if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1) {
    errors.push('Missing or invalid schemaVersion.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  // Referential integrity checks
  const participantIds = new Set(obj.participants!.map((p) => p.id));
  const programmeIds = new Set(obj.programmes!.map((p) => p.id));
  const staffIds = new Set(obj.staff!.map((s) => s.id));

  for (const sr of obj.supportRecords!) {
    if (!participantIds.has(sr.participantId)) {
      errors.push(`Support record ${sr.refCode} references unknown participant ID ${sr.participantId}.`);
    }
    if (!programmeIds.has(sr.agreedActivityId)) {
      errors.push(`Support record ${sr.refCode} references unknown activity ID ${sr.agreedActivityId}.`);
    }
  }
  for (const att of obj.attendance!) {
    if (!participantIds.has(att.participantId)) {
      errors.push(`Attendance ${att.refCode} references unknown participant ID ${att.participantId}.`);
    }
    if (!staffIds.has(att.supportWorkerId)) {
      errors.push(`Attendance ${att.refCode} references unknown staff ID ${att.supportWorkerId}.`);
    }
  }
  for (const inv of obj.invoices!) {
    if (!participantIds.has(inv.participantId)) {
      errors.push(`Invoice ${inv.refCode} references unknown participant ID ${inv.participantId}.`);
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors: errors.slice(0, 10) };
  }

  return { valid: true, errors: [], data: raw as CareCircleDatabase };
}
