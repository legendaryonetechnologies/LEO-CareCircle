import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  CalendarDays,
  List,
  Edit3,
  Archive,
  RotateCcw,
  Eye,
  Clock,
  MapPin,
  Users,
} from 'lucide-react';
import { useCareCircleStore } from '@/store/useCareCircleStore';
import { hasPermission } from '@/lib/permissions';
import { programmeSchema } from '@/lib/businessRules';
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
import type { Programme, ProgrammeStatus } from '@/types/domain';
import { formatDate } from '@/lib/utils';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type ProgForm = {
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
  materialsNote: string;
  leadStaffId: string;
  status: ProgrammeStatus;
};

export function ProgrammesPage() {
  const db = useCareCircleStore((s) => s.db);
  const addProgramme = useCareCircleStore((s) => s.addProgramme);
  const updateProgramme = useCareCircleStore((s) => s.updateProgramme);
  const archiveProgramme = useCareCircleStore((s) => s.archiveProgramme);
  const [params, setParams] = useSearchParams();

  const role = db.settings.activeRole;
  const canCreate = hasPermission(role, 'programmes', 'create');
  const canEdit = hasPermission(role, 'programmes', 'edit');
  const canArchive = hasPermission(role, 'programmes', 'archive');
  const canExport = hasPermission(role, 'programmes', 'export');

  const [view, setView] = useState<'calendar' | 'table'>('calendar');
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Programme | null>(null);
  const [selected, setSelected] = useState<Programme | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Programme | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const defaultForm = (): ProgForm => ({
    name: '',
    category: db.settings.dictionaries.programmeCategories[0] ?? 'Sensory Play',
    durationMinutes: 60,
    groupCapacity: db.settings.defaultSessionCapacity,
    location: db.branches[0]?.rooms[0] ?? 'Room A — Sunbeam',
    branchId: db.branches[0]?.id ?? 'br-chennai',
    staffRoleRequired: 'Support Worker',
    daysOfWeek: ['Mon', 'Wed'],
    startTime: '10:00',
    endTime: '11:00',
    materialsNote: '',
    leadStaffId: db.staff[0]?.id ?? 'st-01',
    status: 'Active',
  });
  const [form, setForm] = useState<ProgForm>(defaultForm);

  useEffect(() => {
    const selId = params.get('selected');
    if (selId) {
      const f = db.programmes.find((p) => p.id === selId);
      if (f) setSelected(f);
    }
  }, [params, db.programmes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.programmes.filter((p) => {
      if (db.settings.activeBranchFilter !== 'all' && p.branchId !== db.settings.activeBranchFilter) return false;
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (q && !`${p.refCode} ${p.name} ${p.category} ${p.location} ${p.materialsNote}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [db.programmes, db.settings.activeBranchFilter, query, catFilter, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setErrors({});
    setForm(defaultForm());
    setFormOpen(true);
  };

  const openEdit = (p: Programme) => {
    setEditing(p);
    setErrors({});
    setForm({
      name: p.name,
      category: p.category,
      durationMinutes: p.durationMinutes,
      groupCapacity: p.groupCapacity,
      location: p.location,
      branchId: p.branchId,
      staffRoleRequired: p.staffRoleRequired,
      daysOfWeek: [...p.daysOfWeek],
      startTime: p.startTime,
      endTime: p.endTime,
      materialsNote: p.materialsNote,
      leadStaffId: p.leadStaffId,
      status: p.status,
    });
    setFormOpen(true);
  };

  const toggleDay = (day: string) => {
    setForm((prev) => ({
      ...prev,
      daysOfWeek: prev.daysOfWeek.includes(day)
        ? prev.daysOfWeek.filter((d) => d !== day)
        : [...prev.daysOfWeek, day],
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = programmeSchema.safeParse(form);
    if (!res.success) {
      const next: Record<string, string> = {};
      for (const issue of res.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    const scheduleSummary = `${res.data.daysOfWeek.join(' / ')} · ${res.data.startTime}–${res.data.endTime}`;
    const payload = { ...res.data, materialsNote: res.data.materialsNote ?? '', scheduleSummary };
    if (editing) {
      updateProgramme(editing.id, payload, 'Updated schedule, capacity, or materials.');
      if (selected?.id === editing.id) setSelected({ ...editing, ...payload });
    } else {
      const created = addProgramme(payload);
      setSelected(created);
    }
    setFormOpen(false);
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const headers = ['Ref ID', 'Activity Name', 'Category', 'Duration (min)', 'Capacity', 'Location', 'Staff Role', 'Schedule', 'Status'];
    const rows = filtered.map((p) => [p.refCode, p.name, p.category, p.durationMinutes, p.groupCapacity, p.location, p.staffRoleRequired, p.scheduleSummary, p.status]);
    if (type === 'csv') exportToCSV('leo-carecircle-programmes.csv', headers, rows);
    else exportToExcel('leo-carecircle-programmes.xlsx', 'Programmes', headers, rows);
  };

  const staffName = (id: string) => db.staff.find((s) => s.id === id)?.name ?? '—';
  const enrolledCount = (programmeId: string) =>
    db.supportRecords.filter((sr) => sr.agreedActivityId === programmeId && sr.status !== 'Archived').length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Programmes & Activities"
        description="Manually configured centre schedules, room capacities, staff roles, and materials notes. No automated clinical recommendations."
        badge={`${filtered.length} activities`}
        actions={
          <>
            {canExport && (
              <>
                <Button variant="outline" size="sm" onClick={() => handleExport('csv')}><Download className="h-3.5 w-3.5" /> CSV</Button>
                <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}><Download className="h-3.5 w-3.5" /> Excel</Button>
              </>
            )}
            {canCreate && <Button variant="primary" size="sm" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> Add Activity</Button>}
          </>
        }
      />

      {/* Toolbar */}
      <div className="card-surface flex flex-col gap-3 rounded-2xl p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search activities, rooms, materials…" className="input-base w-full pl-8 text-xs" />
          </div>
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="input-base text-xs">
            <option value="all">All Categories</option>
            {db.settings.dictionaries.programmeCategories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-base text-xs">
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Full">Full</option>
            <option value="Draft">Draft</option>
            <option value="Archived">Archived</option>
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 self-start">
          <button type="button" onClick={() => setView('calendar')} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${view === 'calendar' ? 'bg-teal-600 text-white' : 'text-[var(--text-secondary)]'}`}>
            <CalendarDays className="h-3.5 w-3.5" /> Weekly Schedule
          </button>
          <button type="button" onClick={() => setView('table')} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${view === 'table' ? 'bg-teal-600 text-white' : 'text-[var(--text-secondary)]'}`}>
            <List className="h-3.5 w-3.5" /> Table
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<CalendarDays className="h-6 w-6" />} title="No activities found" description="Adjust your filters or create a new centre-provided activity." />
      ) : view === 'calendar' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {WEEKDAYS.map((day) => {
            const items = filtered
              .filter((p) => p.daysOfWeek.includes(day) && p.status !== 'Archived')
              .sort((a, b) => a.startTime.localeCompare(b.startTime));
            return (
              <div key={day} className="card-surface flex flex-col rounded-2xl p-3">
                <div className="mb-3 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-navy-800 dark:text-peach-100">{day}</span>
                  <span className="rounded-full bg-peach-100 px-2 py-0.5 text-[10px] font-bold text-peach-800 dark:bg-navy-800 dark:text-peach-200">{items.length}</span>
                </div>
                <div className="space-y-2.5 flex-1">
                  {items.length === 0 ? (
                    <p className="py-4 text-center text-[11px] text-[var(--text-muted)]">No sessions</p>
                  ) : (
                    items.map((p) => {
                      const count = enrolledCount(p.id);
                      return (
                        <button
                          key={`${day}-${p.id}`}
                          type="button"
                          onClick={() => setSelected(p)}
                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-left transition hover:border-teal-400"
                        >
                          <div className="flex items-center justify-between text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                            <span>{p.startTime}–{p.endTime}</span>
                            <span>{count}/{p.groupCapacity}</span>
                          </div>
                          <div className="mt-1 text-xs font-bold text-navy-900 dark:text-peach-50 leading-snug">{p.name}</div>
                          <div className="mt-1 flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span className="truncate">{p.location}</span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card-surface overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="px-4 py-3 font-semibold">Ref ID</th>
                  <th className="px-4 py-3 font-semibold">Activity Name</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Duration</th>
                  <th className="px-4 py-3 font-semibold">Capacity</th>
                  <th className="px-4 py-3 font-semibold">Location</th>
                  <th className="px-4 py-3 font-semibold">Staff Role</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-[var(--bg-surface)]">
                    <td className="px-4 py-3 font-bold text-teal-700 dark:text-teal-300">{p.refCode}</td>
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => setSelected(p)} className="font-semibold text-navy-900 hover:underline dark:text-peach-50">{p.name}</button>
                      <div className="text-[10px] text-[var(--text-muted)]">{p.scheduleSummary}</div>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{p.category}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{p.durationMinutes} min</td>
                    <td className="px-4 py-3 whitespace-nowrap">{enrolledCount(p.id)} / {p.groupCapacity}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{p.location}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{p.staffRoleRequired}</td>
                    <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => setSelected(p)} className="rounded-lg p-1.5 hover:bg-[var(--bg-muted)]"><Eye className="h-3.5 w-3.5" /></button>
                        {canEdit && <button type="button" onClick={() => openEdit(p)} className="rounded-lg p-1.5 hover:bg-[var(--bg-muted)]"><Edit3 className="h-3.5 w-3.5" /></button>}
                        {canArchive && (
                          <button type="button" onClick={() => setArchiveTarget(p)} className="rounded-lg p-1.5 hover:bg-[var(--bg-muted)]">
                            {p.status === 'Archived' ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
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

      {/* Create / Edit Modal */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? `Edit ${editing.refCode}` : 'Add Centre Activity'} subtitle="Manual scheduling only — no clinical or therapeutic recommendations.">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Activity Name" required error={errors.name}>
              <input className="input-base w-full" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g., Morning Story Circle" />
            </FormField>
            <FormField label="Category" required>
              <select className="input-base w-full" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {db.settings.dictionaries.programmeCategories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </FormField>
            <FormField label="Duration (minutes)" required error={errors.durationMinutes}>
              <input type="number" min={15} max={360} className="input-base w-full" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })} />
            </FormField>
            <FormField label="Group Capacity" required error={errors.groupCapacity}>
              <input type="number" min={1} max={40} className="input-base w-full" value={form.groupCapacity} onChange={(e) => setForm({ ...form, groupCapacity: Number(e.target.value) })} />
            </FormField>
            <FormField label="Branch" required>
              <select className="input-base w-full" value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                {db.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </FormField>
            <FormField label="Location / Room" required error={errors.location}>
              <input className="input-base w-full" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} list="rooms-list" />
              <datalist id="rooms-list">
                {db.branches.flatMap((b) => b.rooms).map((r) => <option key={r} value={r} />)}
              </datalist>
            </FormField>
            <FormField label="Staff Role Required" required>
              <select className="input-base w-full" value={form.staffRoleRequired} onChange={(e) => setForm({ ...form, staffRoleRequired: e.target.value })}>
                <option value="Support Worker">Support Worker</option>
                <option value="Programme Facilitator">Programme Facilitator</option>
                <option value="Coordinator">Coordinator</option>
                <option value="Family Liaison">Family Liaison</option>
              </select>
            </FormField>
            <FormField label="Lead Staff" required>
              <select className="input-base w-full" value={form.leadStaffId} onChange={(e) => setForm({ ...form, leadStaffId: e.target.value })}>
                {db.staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.roleLabel})</option>)}
              </select>
            </FormField>
            <FormField label="Start Time" required>
              <input type="time" className="input-base w-full" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
            </FormField>
            <FormField label="End Time" required>
              <input type="time" className="input-base w-full" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
            </FormField>
          </div>

          <FormField label="Days of Week" required error={errors.daysOfWeek}>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    form.daysOfWeek.includes(day)
                      ? 'border-teal-600 bg-teal-600 text-white'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>
          </FormField>

          <FormField label="Status" required>
            <select className="input-base w-full" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ProgrammeStatus })}>
              <option value="Active">Active</option>
              <option value="Draft">Draft</option>
              <option value="Full">Full</option>
              <option value="Archived">Archived</option>
            </select>
          </FormField>

          <FormField label="Materials Note">
            <textarea rows={2} className="input-base w-full" value={form.materialsNote} onChange={(e) => setForm({ ...form, materialsNote: e.target.value })} placeholder="Non-clinical activity materials, cushions, cards…" />
          </FormField>

          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">{editing ? 'Save Changes' : 'Create Activity'}</Button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => {
          setSelected(null);
          if (params.has('selected')) {
            params.delete('selected');
            setParams(params, { replace: true });
          }
        }}
        title={selected ? `${selected.refCode} · ${selected.name}` : ''}
        subtitle={selected ? `${selected.category} · ${selected.scheduleSummary}` : ''}
      >
        {selected && (() => {
          const linkedSR = db.supportRecords.filter((sr) => sr.agreedActivityId === selected.id);
          return (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge status={selected.status} />
                {canEdit && <Button size="sm" variant="outline" onClick={() => openEdit(selected)}>Edit Activity</Button>}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-[var(--bg-surface)] p-3 border border-[var(--border-subtle)]">
                  <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-[var(--text-muted)]"><Clock className="h-3 w-3" /> Duration</div>
                  <div className="mt-1 font-bold">{selected.durationMinutes} min</div>
                </div>
                <div className="rounded-xl bg-[var(--bg-surface)] p-3 border border-[var(--border-subtle)]">
                  <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-[var(--text-muted)]"><Users className="h-3 w-3" /> Capacity</div>
                  <div className="mt-1 font-bold">{linkedSR.length} / {selected.groupCapacity} linked</div>
                </div>
                <div className="rounded-xl bg-[var(--bg-surface)] p-3 border border-[var(--border-subtle)]">
                  <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-[var(--text-muted)]"><MapPin className="h-3 w-3" /> Room</div>
                  <div className="mt-1 font-bold">{selected.location}</div>
                </div>
              </div>
              <div className="rounded-xl bg-peach-50/70 p-3 border border-peach-200 dark:bg-navy-800/60 dark:border-navy-700">
                <div className="font-bold text-peach-900 dark:text-peach-200">Materials & Preparation Note</div>
                <p className="mt-1">{selected.materialsNote || 'No materials specified.'}</p>
                <p className="mt-2 text-[11px] text-[var(--text-muted)]">Lead Staff: {staffName(selected.leadStaffId)} · Role: {selected.staffRoleRequired}</p>
              </div>
              <div>
                <h4 className="mb-2 font-bold">Linked Individual Support Records ({linkedSR.length})</h4>
                {linkedSR.length === 0 ? <p className="text-[var(--text-muted)]">No support records linked yet.</p> : (
                  <div className="space-y-1.5">
                    {linkedSR.map((sr) => {
                      const p = db.participants.find((x) => x.id === sr.participantId);
                      return (
                        <div key={sr.id} className="flex items-center justify-between rounded-lg bg-[var(--bg-surface)] px-3 py-2 border border-[var(--border-subtle)]">
                          <span><strong>{sr.refCode}</strong> · {p?.alias} — {sr.goalLabel}</span>
                          <StatusBadge status={sr.status} />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">Last updated: {formatDate(selected.updatedAt.slice(0, 10))}</p>
            </div>
          );
        })()}
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => archiveTarget && archiveProgramme(archiveTarget.id, archiveTarget.status !== 'Archived')}
        title={archiveTarget?.status === 'Archived' ? 'Restore Activity?' : 'Archive Activity?'}
        message={`This will mark ${archiveTarget?.name} as ${archiveTarget?.status === 'Archived' ? 'Active' : 'Archived'}.`}
        confirmLabel={archiveTarget?.status === 'Archived' ? 'Restore' : 'Archive'}
      />
    </div>
  );
}
