import { create } from 'zustand';
import type {
  ActivityLogEntry,
  AttendanceRecord,
  Branch,
  BusinessSettings,
  CareCircleDatabase,
  FeeInvoice,
  FeePlan,
  ObservationUpdate,
  Participant,
  PaymentEntry,
  Programme,
  RoleKey,
  SupportRecord,
} from '@/types/domain';
import { createSeedDatabase } from '@/data/seedData';
import {
  computeInvoiceTotals,
  deriveInvoiceStatus,
  validateDatabaseBackup,
} from '@/lib/businessRules';
import { ROLE_DEFINITIONS } from '@/lib/permissions';
import { makeId, nextRefCode, nowISO, todayISO } from '@/lib/utils';

const STORAGE_KEY = 'leo_carecircle_db_v1';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}

function loadDatabase(): CareCircleDatabase {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDatabase();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    const check = validateDatabaseBackup(parsed);
    if (check.valid && check.data) {
      return check.data;
    }
  } catch {
    // Fallback to seed if storage corrupted or unavailable
  }
  const seed = createSeedDatabase();
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  } catch {
    // Ignore quota errors
  }
  return seed;
}

function persist(db: CareCircleDatabase): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Storage full or disabled
  }
}

function pushLog(
  db: CareCircleDatabase,
  module: ActivityLogEntry['module'],
  action: string,
  entityRef: string,
  summary: string,
  entityId?: string
): ActivityLogEntry[] {
  const role = db.settings.activeRole;
  const actor = ROLE_DEFINITIONS[role]?.demoUserName ?? 'Demo User';
  const entry: ActivityLogEntry = {
    id: makeId('log'),
    timestamp: nowISO(),
    actor,
    actorRole: role,
    module,
    action,
    entityRef,
    entityId,
    summary,
  };
  return [entry, ...db.activityLog].slice(0, 200);
}

interface CareCircleStore {
  db: CareCircleDatabase;
  toasts: ToastItem[];
  addToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Settings & session
  setActiveRole: (role: RoleKey) => void;
  setActiveBranchFilter: (branchId: string) => void;
  toggleTheme: () => void;
  updateSettings: (patch: Partial<BusinessSettings>) => void;
  addFeePlan: (plan: Omit<FeePlan, 'id'>) => void;
  updateFeePlan: (id: string, patch: Partial<FeePlan>) => void;
  addBranch: (branch: Omit<Branch, 'id'>) => void;

  // Participants
  addParticipant: (input: Omit<Participant, 'id' | 'refCode' | 'revisions' | 'createdAt' | 'updatedAt'>) => Participant;
  updateParticipant: (id: string, patch: Partial<Participant>, summary?: string) => void;
  archiveParticipant: (id: string, archive?: boolean) => void;

  // Programmes
  addProgramme: (input: Omit<Programme, 'id' | 'refCode' | 'revisions' | 'createdAt' | 'updatedAt'>) => Programme;
  updateProgramme: (id: string, patch: Partial<Programme>, summary?: string) => void;
  archiveProgramme: (id: string, archive?: boolean) => void;

  // Support Records
  addSupportRecord: (input: Omit<SupportRecord, 'id' | 'refCode' | 'revisions' | 'createdAt' | 'updatedAt'>) => SupportRecord;
  updateSupportRecord: (id: string, patch: Partial<SupportRecord>, summary?: string) => void;
  reviewSupportRecord: (id: string, decision: 'approve' | 'return', comment: string) => void;

  // Attendance
  addAttendance: (input: Omit<AttendanceRecord, 'id' | 'refCode' | 'createdAt' | 'updatedAt'>) => AttendanceRecord;
  updateAttendance: (id: string, patch: Partial<AttendanceRecord>) => void;
  reverseAttendance: (id: string, reason: string) => void;

  // Observations & Family Updates
  addObservation: (input: Omit<ObservationUpdate, 'id' | 'refCode' | 'revisions' | 'createdAt' | 'updatedAt'>) => ObservationUpdate;
  updateObservation: (id: string, patch: Partial<ObservationUpdate>, summary?: string) => void;
  reviewObservation: (id: string, status: ObservationUpdate['reviewStatus'], note: string) => void;

  // Fees & Payments
  addInvoice: (input: Omit<FeeInvoice, 'id' | 'refCode' | 'totalCharge' | 'paidAmount' | 'balance' | 'payments' | 'revisions' | 'createdAt' | 'updatedAt'>) => FeeInvoice;
  updateInvoice: (id: string, patch: Partial<FeeInvoice>, summary?: string) => void;
  recordPayment: (invoiceId: string, payment: Omit<PaymentEntry, 'id' | 'refCode' | 'recordedBy'>) => { ok: boolean; error?: string };
  reverseInvoice: (invoiceId: string, reason: string) => void;

  // Backup / Restore / Reset
  restoreDatabase: (raw: unknown) => { ok: boolean; errors: string[] };
  resetDemoData: () => void;
}

export const useCareCircleStore = create<CareCircleStore>((set, get) => {
  const initialDb = loadDatabase();
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', initialDb.settings.theme === 'dark');
  }

  const commit = (updater: (prev: CareCircleDatabase) => CareCircleDatabase): CareCircleDatabase => {
    let next!: CareCircleDatabase;
    set((state) => {
      next = {
        ...updater(state.db),
        lastSavedAt: nowISO(),
      };
      persist(next);
      return { db: next };
    });
    return next;
  };

  return {
    db: initialDb,
    toasts: [],

    addToast: (toast) => {
      const id = makeId('toast');
      set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 4200);
    },

    dismissToast: (id) => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    },

    setActiveRole: (role) => {
      commit((prev) => ({
        ...prev,
        settings: { ...prev.settings, activeRole: role },
        activityLog: pushLog(
          prev,
          'settings',
          'Switched role (demo)',
          ROLE_DEFINITIONS[role].shortLabel,
          `Switched demo session to ${ROLE_DEFINITIONS[role].label}.`
        ),
      }));
      get().addToast({
        type: 'info',
        title: `Role: ${ROLE_DEFINITIONS[role].label}`,
        message: 'Permissions updated (frontend demo simulation).',
      });
    },

    setActiveBranchFilter: (branchId) => {
      commit((prev) => ({
        ...prev,
        settings: { ...prev.settings, activeBranchFilter: branchId },
      }));
    },

    toggleTheme: () => {
      const nextTheme = get().db.settings.theme === 'dark' ? 'light' : 'dark';
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', nextTheme === 'dark');
      }
      commit((prev) => ({
        ...prev,
        settings: { ...prev.settings, theme: nextTheme },
      }));
    },

    updateSettings: (patch) => {
      if (patch.theme && typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', patch.theme === 'dark');
      }
      commit((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...patch,
          numbering: patch.numbering
            ? { ...prev.settings.numbering, ...patch.numbering }
            : prev.settings.numbering,
          dictionaries: patch.dictionaries
            ? { ...prev.settings.dictionaries, ...patch.dictionaries }
            : prev.settings.dictionaries,
          notifications: patch.notifications
            ? { ...prev.settings.notifications, ...patch.notifications }
            : prev.settings.notifications,
        },
        activityLog: pushLog(prev, 'settings', 'Updated settings', 'SETTINGS', 'Saved centre configuration changes.'),
      }));
      get().addToast({ type: 'success', title: 'Settings saved', message: 'Changes persisted locally in browser storage.' });
    },

    addFeePlan: (plan) => {
      commit((prev) => ({
        ...prev,
        feePlans: [...prev.feePlans, { ...plan, id: makeId('fp') }],
        activityLog: pushLog(prev, 'settings', 'Added fee plan', plan.name, `Created demo fee plan "${plan.name}".`),
      }));
      get().addToast({ type: 'success', title: 'Fee plan added' });
    },

    updateFeePlan: (id, patch) => {
      commit((prev) => ({
        ...prev,
        feePlans: prev.feePlans.map((fp) => (fp.id === id ? { ...fp, ...patch } : fp)),
      }));
      get().addToast({ type: 'success', title: 'Fee plan updated' });
    },

    addBranch: (branch) => {
      commit((prev) => ({
        ...prev,
        branches: [...prev.branches, { ...branch, id: makeId('br') }],
        activityLog: pushLog(prev, 'settings', 'Added branch', branch.name, `Added centre branch "${branch.name}".`),
      }));
      get().addToast({ type: 'success', title: 'Branch added' });
    },

    addParticipant: (input) => {
      const db = get().db;
      const actor = ROLE_DEFINITIONS[db.settings.activeRole].demoUserName;
      const refCode = nextRefCode(
        db.settings.numbering.participantPrefix,
        db.participants.map((p) => p.refCode)
      );
      const record: Participant = {
        ...input,
        id: makeId('p'),
        refCode,
        revisions: [{ version: 1, changedAt: nowISO(), changedBy: actor, summary: 'Participant profile created.' }],
        createdAt: nowISO(),
        updatedAt: nowISO(),
      };
      commit((prev) => ({
        ...prev,
        participants: [record, ...prev.participants],
        activityLog: pushLog(prev, 'participants', 'Created', record.refCode, `Registered fictional participant ${record.alias}.`, record.id),
      }));
      get().addToast({ type: 'success', title: `${record.refCode} created`, message: `${record.alias} registered.` });
      return record;
    },

    updateParticipant: (id, patch, summary = 'Updated participant profile.') => {
      commit((prev) => {
        const actor = ROLE_DEFINITIONS[prev.settings.activeRole].demoUserName;
        const target = prev.participants.find((p) => p.id === id);
        if (!target) return prev;
        const nextVersion = target.revisions.length + 1;
        return {
          ...prev,
          participants: prev.participants.map((p) =>
            p.id === id
              ? {
                  ...p,
                  ...patch,
                  updatedAt: nowISO(),
                  revisions: [
                    ...p.revisions,
                    { version: nextVersion, changedAt: nowISO(), changedBy: actor, summary },
                  ],
                }
              : p
          ),
          activityLog: pushLog(prev, 'participants', 'Updated', target.refCode, summary, id),
        };
      });
      get().addToast({ type: 'success', title: 'Participant updated' });
    },

    archiveParticipant: (id, archive = true) => {
      const status = archive ? 'Archived' : 'Active';
      get().updateParticipant(id, { status }, archive ? 'Archived participant record.' : 'Restored participant record.');
    },

    addProgramme: (input) => {
      const db = get().db;
      const actor = ROLE_DEFINITIONS[db.settings.activeRole].demoUserName;
      const refCode = nextRefCode(
        db.settings.numbering.programmePrefix,
        db.programmes.map((p) => p.refCode)
      );
      const record: Programme = {
        ...input,
        id: makeId('prg'),
        refCode,
        revisions: [{ version: 1, changedAt: nowISO(), changedBy: actor, summary: 'Activity configured.' }],
        createdAt: nowISO(),
        updatedAt: nowISO(),
      };
      commit((prev) => ({
        ...prev,
        programmes: [record, ...prev.programmes],
        activityLog: pushLog(prev, 'programmes', 'Created', record.refCode, `Added activity "${record.name}".`, record.id),
      }));
      get().addToast({ type: 'success', title: `${record.refCode} added`, message: record.name });
      return record;
    },

    updateProgramme: (id, patch, summary = 'Updated activity configuration.') => {
      commit((prev) => {
        const actor = ROLE_DEFINITIONS[prev.settings.activeRole].demoUserName;
        const target = prev.programmes.find((p) => p.id === id);
        if (!target) return prev;
        return {
          ...prev,
          programmes: prev.programmes.map((p) =>
            p.id === id
              ? {
                  ...p,
                  ...patch,
                  updatedAt: nowISO(),
                  revisions: [
                    ...p.revisions,
                    { version: p.revisions.length + 1, changedAt: nowISO(), changedBy: actor, summary },
                  ],
                }
              : p
          ),
          activityLog: pushLog(prev, 'programmes', 'Updated', target.refCode, summary, id),
        };
      });
      get().addToast({ type: 'success', title: 'Activity updated' });
    },

    archiveProgramme: (id, archive = true) => {
      get().updateProgramme(id, { status: archive ? 'Archived' : 'Active' }, archive ? 'Archived programme.' : 'Restored programme.');
    },

    addSupportRecord: (input) => {
      const db = get().db;
      const actor = ROLE_DEFINITIONS[db.settings.activeRole].demoUserName;
      const refCode = nextRefCode(
        db.settings.numbering.supportPrefix,
        db.supportRecords.map((r) => r.refCode)
      );
      const record: SupportRecord = {
        ...input,
        id: makeId('isr'),
        refCode,
        revisions: [{ version: 1, changedAt: nowISO(), changedBy: actor, summary: 'Staff-entered support record created.' }],
        createdAt: nowISO(),
        updatedAt: nowISO(),
      };
      commit((prev) => ({
        ...prev,
        supportRecords: [record, ...prev.supportRecords],
        activityLog: pushLog(prev, 'support', 'Created', record.refCode, `Added support record for ${record.goalLabel}.`, record.id),
      }));
      get().addToast({ type: 'success', title: `${record.refCode} created` });
      return record;
    },

    updateSupportRecord: (id, patch, summary = 'Updated support record.') => {
      commit((prev) => {
        const actor = ROLE_DEFINITIONS[prev.settings.activeRole].demoUserName;
        const target = prev.supportRecords.find((r) => r.id === id);
        if (!target) return prev;
        return {
          ...prev,
          supportRecords: prev.supportRecords.map((r) =>
            r.id === id
              ? {
                  ...r,
                  ...patch,
                  updatedAt: nowISO(),
                  revisions: [
                    ...r.revisions,
                    { version: r.revisions.length + 1, changedAt: nowISO(), changedBy: actor, summary },
                  ],
                }
              : r
          ),
          activityLog: pushLog(prev, 'support', 'Updated', target.refCode, summary, id),
        };
      });
      get().addToast({ type: 'success', title: 'Support record updated' });
    },

    reviewSupportRecord: (id, decision, comment) => {
      const actor = ROLE_DEFINITIONS[get().db.settings.activeRole].demoUserName;
      const nextStatus = decision === 'approve' ? 'Reviewed' : 'Draft';
      get().updateSupportRecord(
        id,
        {
          status: nextStatus,
          reviewComment: comment,
          reviewedBy: actor,
          reviewedAt: nowISO(),
        },
        decision === 'approve' ? `Reviewed and approved: ${comment || 'Confirmed.'}` : `Returned to Draft: ${comment || 'Needs edits.'}`
      );
    },

    addAttendance: (input) => {
      const db = get().db;
      const refCode = nextRefCode(
        db.settings.numbering.attendancePrefix,
        db.attendance.map((a) => a.refCode)
      );
      const record: AttendanceRecord = {
        ...input,
        id: makeId('att'),
        refCode,
        createdAt: nowISO(),
        updatedAt: nowISO(),
      };
      commit((prev) => ({
        ...prev,
        attendance: [record, ...prev.attendance],
        activityLog: pushLog(prev, 'attendance', 'Logged', record.refCode, `Marked ${record.attendance} on ${record.date}.`, record.id),
      }));
      get().addToast({ type: 'success', title: `${record.refCode} logged`, message: `Attendance: ${record.attendance}` });
      return record;
    },

    updateAttendance: (id, patch) => {
      commit((prev) => {
        const target = prev.attendance.find((a) => a.id === id);
        if (!target) return prev;
        return {
          ...prev,
          attendance: prev.attendance.map((a) =>
            a.id === id ? { ...a, ...patch, updatedAt: nowISO() } : a
          ),
          activityLog: pushLog(prev, 'attendance', 'Updated', target.refCode, `Updated attendance record.`, id),
        };
      });
      get().addToast({ type: 'success', title: 'Attendance updated' });
    },

    reverseAttendance: (id, reason) => {
      commit((prev) => {
        const target = prev.attendance.find((a) => a.id === id);
        if (!target) return prev;
        return {
          ...prev,
          attendance: prev.attendance.map((a) =>
            a.id === id
              ? { ...a, status: 'Reversed', handoverNote: `${a.handoverNote} [Reversed: ${reason}]`.trim(), updatedAt: nowISO() }
              : a
          ),
          activityLog: pushLog(prev, 'attendance', 'Reversed', target.refCode, `Reversed attendance entry: ${reason}`, id),
        };
      });
      get().addToast({ type: 'warning', title: 'Attendance reversed', message: 'Record retained for audit history.' });
    },

    addObservation: (input) => {
      const db = get().db;
      const actor = ROLE_DEFINITIONS[db.settings.activeRole].demoUserName;
      const refCode = nextRefCode(
        db.settings.numbering.observationPrefix,
        db.observations.map((o) => o.refCode)
      );
      const record: ObservationUpdate = {
        ...input,
        id: makeId('obs'),
        refCode,
        revisions: [{ version: 1, changedAt: nowISO(), changedBy: actor, summary: 'Observation and draft update created.' }],
        createdAt: nowISO(),
        updatedAt: nowISO(),
      };
      commit((prev) => ({
        ...prev,
        observations: [record, ...prev.observations],
        activityLog: pushLog(prev, 'observations', 'Created', record.refCode, `Created observation & draft update (${record.reviewStatus}).`, record.id),
      }));
      get().addToast({ type: 'success', title: `${record.refCode} saved`, message: 'Local demo record created.' });
      return record;
    },

    updateObservation: (id, patch, summary = 'Updated observation draft.') => {
      commit((prev) => {
        const actor = ROLE_DEFINITIONS[prev.settings.activeRole].demoUserName;
        const target = prev.observations.find((o) => o.id === id);
        if (!target) return prev;
        return {
          ...prev,
          observations: prev.observations.map((o) =>
            o.id === id
              ? {
                  ...o,
                  ...patch,
                  updatedAt: nowISO(),
                  revisions: [
                    ...o.revisions,
                    { version: o.revisions.length + 1, changedAt: nowISO(), changedBy: actor, summary },
                  ],
                }
              : o
          ),
          activityLog: pushLog(prev, 'observations', 'Updated', target.refCode, summary, id),
        };
      });
      get().addToast({ type: 'success', title: 'Observation updated' });
    },

    reviewObservation: (id, status, note) => {
      const actor = ROLE_DEFINITIONS[get().db.settings.activeRole].demoUserName;
      get().updateObservation(
        id,
        {
          reviewStatus: status,
          acknowledgementNote: note,
          reviewedBy: actor,
          reviewedAt: nowISO(),
        },
        `Status changed to ${status}. ${note}`.trim()
      );
    },

    addInvoice: (input) => {
      const db = get().db;
      const actor = ROLE_DEFINITIONS[db.settings.activeRole].demoUserName;
      const refCode = nextRefCode(
        db.settings.numbering.invoicePrefix,
        db.invoices.map((i) => i.refCode)
      );
      const totals = computeInvoiceTotals(input.baseCharge, input.additionalCharges, input.discountAmount, []);
      const status = deriveInvoiceStatus({ ...input, ...totals }, todayISO());
      const record: FeeInvoice = {
        ...input,
        ...totals,
        status,
        id: makeId('inv'),
        refCode,
        payments: [],
        revisions: [{ version: 1, changedAt: nowISO(), changedBy: actor, summary: `Invoice created (${status}).` }],
        createdAt: nowISO(),
        updatedAt: nowISO(),
      };
      commit((prev) => ({
        ...prev,
        invoices: [record, ...prev.invoices],
        activityLog: pushLog(prev, 'fees', 'Created invoice', record.refCode, `Created ${record.feeCycleLabel} fee record.`, record.id),
      }));
      get().addToast({ type: 'success', title: `${record.refCode} created` });
      return record;
    },

    updateInvoice: (id, patch, summary = 'Updated invoice details.') => {
      commit((prev) => {
        const actor = ROLE_DEFINITIONS[prev.settings.activeRole].demoUserName;
        const target = prev.invoices.find((i) => i.id === id);
        if (!target) return prev;
        const merged = { ...target, ...patch };
        const totals = computeInvoiceTotals(
          merged.baseCharge,
          merged.additionalCharges,
          merged.discountAmount,
          merged.payments
        );
        const status = deriveInvoiceStatus({ ...merged, ...totals }, todayISO());
        return {
          ...prev,
          invoices: prev.invoices.map((i) =>
            i.id === id
              ? {
                  ...merged,
                  ...totals,
                  status,
                  updatedAt: nowISO(),
                  revisions: [
                    ...i.revisions,
                    { version: i.revisions.length + 1, changedAt: nowISO(), changedBy: actor, summary },
                  ],
                }
              : i
          ),
          activityLog: pushLog(prev, 'fees', 'Updated invoice', target.refCode, summary, id),
        };
      });
      get().addToast({ type: 'success', title: 'Fee record updated' });
    },

    recordPayment: (invoiceId, payment) => {
      const db = get().db;
      const inv = db.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (inv.status === 'Voided' || inv.status === 'Reversed') {
        return { ok: false, error: 'Cannot record payment on a voided or reversed invoice.' };
      }
      if (payment.amount <= 0) {
        return { ok: false, error: 'Payment amount must be greater than zero.' };
      }
      if (payment.amount > inv.balance + 0.01) {
        return { ok: false, error: `Amount exceeds outstanding balance (${inv.balance}).` };
      }
      const actor = ROLE_DEFINITIONS[db.settings.activeRole].demoUserName;
      const allPaymentCodes = db.invoices.flatMap((i) => i.payments.map((p) => p.refCode));
      const payRef = nextRefCode(db.settings.numbering.paymentPrefix, allPaymentCodes);
      const entry: PaymentEntry = {
        ...payment,
        id: makeId('pay'),
        refCode: payRef,
        recordedBy: actor,
      };
      commit((prev) => {
        const target = prev.invoices.find((i) => i.id === invoiceId);
        if (!target) return prev;
        const payments = [...target.payments, entry];
        const totals = computeInvoiceTotals(target.baseCharge, target.additionalCharges, target.discountAmount, payments);
        const status = deriveInvoiceStatus({ ...target, ...totals, status: target.status === 'Draft' ? 'Posted' : target.status }, todayISO());
        return {
          ...prev,
          invoices: prev.invoices.map((i) =>
            i.id === invoiceId
              ? {
                  ...i,
                  payments,
                  ...totals,
                  status,
                  updatedAt: nowISO(),
                  revisions: [
                    ...i.revisions,
                    { version: i.revisions.length + 1, changedAt: nowISO(), changedBy: actor, summary: `Recorded demo payment ${payRef} (${entry.amount}).` },
                  ],
                }
              : i
          ),
          activityLog: pushLog(prev, 'fees', 'Recorded payment', target.refCode, `Recorded demo payment ${payRef} of ₹${entry.amount}.`, invoiceId),
        };
      });
      get().addToast({ type: 'success', title: `Payment ${payRef} recorded`, message: 'Local demo receipt updated.' });
      return { ok: true };
    },

    reverseInvoice: (invoiceId, reason) => {
      commit((prev) => {
        const actor = ROLE_DEFINITIONS[prev.settings.activeRole].demoUserName;
        const target = prev.invoices.find((i) => i.id === invoiceId);
        if (!target) return prev;
        return {
          ...prev,
          invoices: prev.invoices.map((i) =>
            i.id === invoiceId
              ? {
                  ...i,
                  status: 'Reversed',
                  notes: `${i.notes} [Reversed: ${reason}]`.trim(),
                  updatedAt: nowISO(),
                  revisions: [
                    ...i.revisions,
                    { version: i.revisions.length + 1, changedAt: nowISO(), changedBy: actor, summary: `Reversed invoice: ${reason}` },
                  ],
                }
              : i
          ),
          activityLog: pushLog(prev, 'fees', 'Reversed invoice', target.refCode, `Reversed fee record: ${reason}`, invoiceId),
        };
      });
      get().addToast({ type: 'warning', title: 'Invoice reversed', message: 'Historical record preserved.' });
    },

    restoreDatabase: (raw) => {
      const check = validateDatabaseBackup(raw);
      if (!check.valid || !check.data) {
        return { ok: false, errors: check.errors };
      }
      const next = {
        ...check.data,
        lastSavedAt: nowISO(),
      };
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next.settings.theme === 'dark');
      }
      persist(next);
      set({ db: next });
      get().addToast({ type: 'success', title: 'Backup restored', message: 'Validated snapshot loaded into local storage.' });
      return { ok: true, errors: [] };
    },

    resetDemoData: () => {
      const fresh = createSeedDatabase();
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', fresh.settings.theme === 'dark');
      }
      persist(fresh);
      set({ db: fresh });
      get().addToast({ type: 'info', title: 'Demo data reset', message: 'Restored default fictional Tamil Nadu dataset.' });
    },
  };
});
