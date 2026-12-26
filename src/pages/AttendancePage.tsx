import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  Clock,
  Users,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';
import { useCareCircleStore } from '@/store/useCareCircleStore';
import { hasPermission } from '@/lib/permissions';
import { attendanceSchema, checkAttendanceConflicts, type ScheduleConflict } from '@/lib/businessRules';
import { exportToCSV, exportToExcel } from '@/lib/exportUtils';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  FormField,
  Modal,
  PageHeader,
  StatusBadge,
} from '@/components/ui/Common';
import type { AttendanceRecord, AttendanceValue, ShiftType } from '@/types/domain';
import { formatDate, todayISO } from '@/lib/utils';

export function AttendancePage() {
  const db = useCareCircleStore((s) => s.db);
  const addAttendance = useCareCircleStore((s) => s.addAttendance);
  const updateAttendance = useCareCircleStore((s) => s.updateAttendance);
  const reverseAttendance = useCareCircleStore((s) => s.reverseAttendance);
  const [params, setParams] = useSearchParams();

  const role = db.settings.activeRole;
  const canCreate = hasPermission(role, 'attendance', 'create');
  const canEdit = hasPermission(role, 'attendance', 'edit');
  const canExport = hasPermission(role, 'attendance', 'export');

  const [tab, setTab] = useState<'log' | 'roster'>(params.get('tab') === 'roster' ? 'roster' : 'log');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [rosterDate, setRosterDate] = useState(todayISO());

  const [formOpen, setFormOpen] = useState(false);
  const [conflicts, setConflicts] = useState<ScheduleConflict[]>([]);
  const [reverseTarget, setReverseTarget] = useState<AttendanceRecord | null>(null);

  const defaultForm = (participantId?: string) => ({
    participantId: participantId || db.participants[0]?.id || '',
    programmeId: db.programmes[0]?.id || '',
    date: todayISO(),
    checkInTime: '09:30',
    checkOutTime: '',
    attendance: 'Present' as AttendanceValue,
    supportWorkerId: db.staff.find((s) => s.role === 'support_worker')?.id || db.staff[0]?.id || '',
    shift: 'Morning (08:30–13:00)' as ShiftType,
    room: db.programmes[0]?.location || 'Room A — Sunbeam',
    handoverNote: '',
  });
  const [form, setForm] = useState(() => defaultForm());
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (params.get('action') === 'new' && canCreate) {
      setForm(defaultForm(params.get('participant') || undefined));
      setConflicts([]);
      setFormOpen(true);
      params.delete('action');
      params.delete('participant');
      setParams(params, { replace: true });
    }
  }, [params, canCreate]);

  // Live conflict check whenever form changes
  useEffect(() => {
    if (!formOpen) return;
    const found = checkAttendanceConflicts(
      {
        ...form,
        checkInTime: form.checkInTime || '',
        checkOutTime: form.checkOutTime || '',
        handoverNote: form.handoverNote || '',
      },
      db.attendance,
      db.programmes
    );
    setConflicts(found);
  }, [form, formOpen, db.attendance, db.programmes]);

  const pName = (id: string) => db.participants.find((p) => p.id === id)?.alias ?? '—';
  const prgName = (id: string) => db.programmes.find((p) => p.id === id)?.name ?? '—';
  const sName = (id: string) => db.staff.find((s) => s.id === id)?.name ?? '—';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.attendance
      .filter((a) => {
        if (dateFilter !== 'all' && a.date !== dateFilter) return false;
        if (statusFilter !== 'all' && a.attendance !== statusFilter) return false;
        const text = `${a.refCode} ${pName(a.participantId)} ${prgName(a.programmeId)} ${sName(a.supportWorkerId)} ${a.room} ${a.handoverNote}`.toLowerCase();
        if (q && !text.includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [db, dateFilter, statusFilter, query]);

  const rosterEntries = useMemo(
    () => db.attendance.filter((a) => a.date === rosterDate && a.status !== 'Reversed'),
    [db.attendance, rosterDate]
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = attendanceSchema.safeParse(form);
    if (!res.success) {
      const next: Record<string, string> = {};
      for (const issue of res.error.issues) {
        const k = String(issue.path[0] ?? 'form');
        if (!next[k]) next[k] = issue.message;
      }
      setErrors(next);
      return;
    }
    const blockingError = conflicts.find((c) => c.severity === 'error');
    if (blockingError) return;

    const hasWarning = conflicts.some((c) => c.severity === 'warning');
    addAttendance({
      ...res.data,
      checkInTime: res.data.checkInTime ?? '',
      checkOutTime: res.data.checkOutTime ?? '',
      handoverNote: res.data.handoverNote ?? '',
      status: hasWarning ? 'Exception' : res.data.checkOutTime ? 'Completed' : 'Open',
    });
    setFormOpen(false);
  };

  const handleQuickCheckOut = (a: AttendanceRecord) => {
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    updateAttendance(a.id, { checkOutTime: hhmm, status: 'Completed' });
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const headers = ['Ref ID', 'Date', 'Participant', 'Session', 'Check-in', 'Check-out', 'Attendance', 'Support Worker', 'Shift', 'Room', 'Status', 'Handover Note'];
    const rows = filtered.map((a) => [a.refCode, a.date, pName(a.participantId), prgName(a.programmeId), a.checkInTime, a.checkOutTime, a.attendance, sName(a.supportWorkerId), a.shift, a.room, a.status, a.handoverNote]);
    if (type === 'csv') exportToCSV('leo-carecircle-attendance.csv', headers, rows);
    else exportToExcel('leo-carecircle-attendance.xlsx', 'Attendance', headers, rows);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Attendance & Staff Roster"
        description="Check-in/out logs, room capacity checks, shift overlap detection, and daily staff handover notes."
        badge={`${filtered.length} logs`}
        actions={
          <>
            {canExport && (
              <>
                <Button variant="outline" size="sm" onClick={() => handleExport('csv')}><Download className="h-3.5 w-3.5" /> CSV</Button>
                <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}><Download className="h-3.5 w-3.5" /> Excel</Button>
              </>
            )}
            {canCreate && (
              <Button variant="teal" size="sm" onClick={() => { setErrors({}); setForm(defaultForm()); setFormOpen(true); }}>
                <Plus className="h-3.5 w-3.5" /> Log Attendance
              </Button>
            )}
          </>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1">
          <button
            type="button"
            onClick={() => setTab('log')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${tab === 'log' ? 'bg-navy-800 text-white dark:bg-peach-500' : 'text-[var(--text-secondary)]'}`}
          >
            <Clock className="h-3.5 w-3.5" /> Attendance Log
          </button>
          <button
            type="button"
            onClick={() => setTab('roster')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${tab === 'roster' ? 'bg-navy-800 text-white dark:bg-peach-500' : 'text-[var(--text-secondary)]'}`}
          >
            <Users className="h-3.5 w-3.5" /> Daily Staff Roster & Handover
          </button>
        </div>

        {tab === 'roster' && (
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">Roster Date:</span>
            <input type="date" value={rosterDate} onChange={(e) => setRosterDate(e.target.value)} className="input-base text-xs" />
          </div>
        )}
      </div>

      {tab === 'log' ? (
        <>
          <div className="card-surface flex flex-wrap items-center gap-2 rounded-2xl p-3.5">
            <div className="relative min-w-[200px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search participant, room, worker…" className="input-base w-full pl-8 text-xs" />
            </div>
            <select value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="input-base text-xs">
              <option value="all">All Dates</option>
              <option value={todayISO()}>Today ({formatDate(todayISO(), 'dd MMM')})</option>
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-base text-xs">
              <option value="all">All Attendance</option>
              <option value="Present">Present</option>
              <option value="Late">Late</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Excused">Excused</option>
              <option value="Absent">Absent</option>
            </select>
          </div>

          {filtered.length === 0 ? (
            <EmptyState icon={<Clock className="h-6 w-6" />} title="No attendance records found" description="Log a participant check-in to start tracking attendance and staff coverage." />
          ) : (
            <div className="card-surface overflow-hidden rounded-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                    <tr className="border-b border-[var(--border-subtle)]">
                      <th className="px-4 py-3 font-semibold">Ref ID</th>
                      <th className="px-4 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Participant</th>
                      <th className="px-4 py-3 font-semibold">Session / Room</th>
                      <th className="px-4 py-3 font-semibold">Check-in / Out</th>
                      <th className="px-4 py-3 font-semibold">Attendance</th>
                      <th className="px-4 py-3 font-semibold">Support Worker</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filtered.map((a) => (
                      <tr key={a.id} className="hover:bg-[var(--bg-surface)]">
                        <td className="px-4 py-3 font-bold text-teal-700 dark:text-teal-300">{a.refCode}</td>
                        <td className="px-4 py-3 whitespace-nowrap">{formatDate(a.date)}</td>
                        <td className="px-4 py-3 font-semibold text-navy-900 dark:text-peach-50">{pName(a.participantId)}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium">{prgName(a.programmeId)}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">{a.room}</div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-[var(--text-secondary)]">
                          {a.checkInTime || '—'} → {a.checkOutTime || 'Active'}
                        </td>
                        <td className="px-4 py-3"><StatusBadge status={a.attendance} /></td>
                        <td className="px-4 py-3">
                          <div>{sName(a.supportWorkerId)}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">{a.shift.split(' ')[0]}</div>
                        </td>
                        <td className="px-4 py-3"><StatusBadge status={a.status} /></td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            {canEdit && a.status === 'Open' && !a.checkOutTime && (
                              <Button size="sm" variant="outline" onClick={() => handleQuickCheckOut(a)}>
                                <CheckCircle2 className="h-3 w-3" /> Out
                              </Button>
                            )}
                            {canEdit && a.status !== 'Reversed' && (
                              <button
                                type="button"
                                title="Reverse entry (retain audit trail)"
                                onClick={() => setReverseTarget(a)}
                                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {db.staff.map((st) => {
            const shifts = rosterEntries.filter((a) => a.supportWorkerId === st.id);
            const rooms = Array.from(new Set(shifts.map((s) => s.room)));
            const hasOverlap = rooms.length > 1;
            return (
              <div key={st.id} className="card-surface rounded-2xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-navy-900 dark:text-peach-50">{st.name}</h3>
                    <p className="text-[11px] text-[var(--text-muted)]">{st.roleLabel} · Default: {st.shiftDefault.split(' ')[0]}</p>
                  </div>
                  <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:bg-teal-900/40 dark:text-teal-200">
                    {shifts.length} assigned
                  </span>
                </div>
                {hasOverlap && (
                  <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-peach-100 px-2.5 py-1.5 text-[11px] font-medium text-peach-900 dark:bg-peach-950/40 dark:text-peach-200">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Multiple rooms assigned ({rooms.join(', ')}) — check overlap.
                  </div>
                )}
                <div className="mt-3 space-y-2">
                  {shifts.length === 0 ? (
                    <p className="py-3 text-xs text-[var(--text-muted)]">No sessions logged on {formatDate(rosterDate)}.</p>
                  ) : (
                    shifts.map((sh) => (
                      <div key={sh.id} className="rounded-xl bg-[var(--bg-surface)] p-2.5 text-xs border border-[var(--border-subtle)]">
                        <div className="flex items-center justify-between font-semibold">
                          <span>{pName(sh.participantId)}</span>
                          <StatusBadge status={sh.attendance} />
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{prgName(sh.programmeId)} · {sh.room}</div>
                        {sh.handoverNote && (
                          <div className="mt-1.5 rounded-lg bg-[var(--bg-card)] px-2 py-1 text-[11px] text-[var(--text-secondary)]">
                            Handover: {sh.handoverNote}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Log Attendance Modal */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="Log Attendance & Shift Assignment" subtitle="Automatic duplicate, room capacity, and staff overlap checks run before saving.">
        <form onSubmit={handleSave} className="space-y-4">
          {conflicts.length > 0 && (
            <div className="space-y-2">
              {conflicts.map((c, idx) => (
                <div
                  key={idx}
                  className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                    c.severity === 'error'
                      ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200'
                      : 'border-peach-200 bg-peach-50 text-peach-900 dark:border-peach-800 dark:bg-peach-950/30 dark:text-peach-200'
                  }`}
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{c.message}</span>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Participant" required error={errors.participantId}>
              <select className="input-base w-full" value={form.participantId} onChange={(e) => setForm({ ...form, participantId: e.target.value })}>
                {db.participants.filter((p) => p.status !== 'Archived').map((p) => <option key={p.id} value={p.id}>{p.refCode} · {p.alias}</option>)}
              </select>
            </FormField>
            <FormField label="Session / Programme" required error={errors.programmeId}>
              <select
                className="input-base w-full"
                value={form.programmeId}
                onChange={(e) => {
                  const prg = db.programmes.find((p) => p.id === e.target.value);
                  setForm({ ...form, programmeId: e.target.value, room: prg?.location ?? form.room });
                }}
              >
                {db.programmes.filter((p) => p.status !== 'Archived').map((p) => <option key={p.id} value={p.id}>{p.name} (Cap: {p.groupCapacity})</option>)}
              </select>
            </FormField>
            <FormField label="Date" required error={errors.date}>
              <input type="date" className="input-base w-full" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </FormField>
            <FormField label="Attendance Status" required>
              <select className="input-base w-full" value={form.attendance} onChange={(e) => setForm({ ...form, attendance: e.target.value as AttendanceValue })}>
                <option value="Present">Present</option>
                <option value="Late">Late</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Excused">Excused</option>
                <option value="Absent">Absent</option>
              </select>
            </FormField>
            <FormField label="Check-in Time">
              <input type="time" className="input-base w-full" value={form.checkInTime} onChange={(e) => setForm({ ...form, checkInTime: e.target.value })} />
            </FormField>
            <FormField label="Check-out Time">
              <input type="time" className="input-base w-full" value={form.checkOutTime} onChange={(e) => setForm({ ...form, checkOutTime: e.target.value })} />
            </FormField>
            <FormField label="Support Worker" required>
              <select className="input-base w-full" value={form.supportWorkerId} onChange={(e) => setForm({ ...form, supportWorkerId: e.target.value })}>
                {db.staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.roleLabel})</option>)}
              </select>
            </FormField>
            <FormField label="Shift" required>
              <select className="input-base w-full" value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value as ShiftType })}>
                <option value="Morning (08:30–13:00)">Morning (08:30–13:00)</option>
                <option value="Afternoon (13:00–17:30)">Afternoon (13:00–17:30)</option>
                <option value="Full Day (08:30–17:00)">Full Day (08:30–17:00)</option>
              </select>
            </FormField>
          </div>
          <FormField label="Room" required error={errors.room}>
            <input className="input-base w-full" value={form.room} onChange={(e) => setForm({ ...form, room: e.target.value })} />
          </FormField>
          <FormField label="Daily Handover Note">
            <textarea rows={2} className="input-base w-full" value={form.handoverNote} onChange={(e) => setForm({ ...form, handoverNote: e.target.value })} placeholder="Brief non-clinical handover context…" />
          </FormField>
          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" variant="teal" disabled={conflicts.some((c) => c.severity === 'error')}>
              Save Attendance
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        onConfirm={() => reverseTarget && reverseAttendance(reverseTarget.id, 'Corrected via reversal')}
        title="Reverse Attendance Entry?"
        message={`This marks ${reverseTarget?.refCode} as Reversed while keeping the record in the audit trail.`}
        confirmLabel="Reverse Entry"
        danger
      />
    </div>
  );
}
