import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  LayoutGrid,
  List,
  CheckCircle2,
  RotateCcw,
  Edit3,
  ClipboardList,
  Calendar,
} from 'lucide-react';
import { useCareCircleStore } from '@/store/useCareCircleStore';
import { hasPermission } from '@/lib/permissions';
import { supportRecordSchema } from '@/lib/businessRules';
import { exportToCSV, exportToExcel } from '@/lib/exportUtils';
import {
  Button,
  DemoBanner,
  EmptyState,
  FormField,
  Modal,
  PageHeader,
  StatusBadge,
} from '@/components/ui/Common';
import type { SupportRecord, SupportRecordStatus } from '@/types/domain';
import { formatDate, todayISO } from '@/lib/utils';

export function SupportRecordsPage() {
  const db = useCareCircleStore((s) => s.db);
  const addSupportRecord = useCareCircleStore((s) => s.addSupportRecord);
  const updateSupportRecord = useCareCircleStore((s) => s.updateSupportRecord);
  const reviewSupportRecord = useCareCircleStore((s) => s.reviewSupportRecord);
  const [params, setParams] = useSearchParams();

  const role = db.settings.activeRole;
  const canCreate = hasPermission(role, 'support', 'create');
  const canEdit = hasPermission(role, 'support', 'edit');
  const canApprove = hasPermission(role, 'support', 'approve');
  const canExport = hasPermission(role, 'support', 'export');

  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState(params.get('status') || 'all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SupportRecord | null>(null);
  const [selected, setSelected] = useState<SupportRecord | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const defaultForm = (participantId?: string) => ({
    participantId: participantId || db.participants[0]?.id || '',
    goalLabel: db.settings.dictionaries.goalLabels[0] ?? 'Routine Transition Comfort',
    preference: '',
    agreedActivityId: db.programmes[0]?.id || '',
    reviewDate: todayISO(),
    responsibleUserId: db.staff[0]?.id || '',
    status: 'Draft' as SupportRecordStatus,
    staffNotes: '',
  });
  const [form, setForm] = useState(() => defaultForm());

  useEffect(() => {
    const selId = params.get('selected');
    if (selId) {
      const f = db.supportRecords.find((s) => s.id === selId);
      if (f) setSelected(f);
    }
    if (params.get('action') === 'new' && canCreate) {
      setEditing(null);
      setForm(defaultForm(params.get('participant') || undefined));
      setFormOpen(true);
      params.delete('action');
      params.delete('participant');
      setParams(params, { replace: true });
    }
  }, [params, db.supportRecords, canCreate]);

  const pName = (id: string) => db.participants.find((p) => p.id === id)?.alias ?? '—';
  const prgName = (id: string) => db.programmes.find((p) => p.id === id)?.name ?? '—';
  const staffName = (id: string) => db.staff.find((s) => s.id === id)?.name ?? '—';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.supportRecords.filter((sr) => {
      if (statusFilter !== 'all' && sr.status !== statusFilter) return false;
      const text = `${sr.refCode} ${pName(sr.participantId)} ${sr.goalLabel} ${sr.preference} ${prgName(sr.agreedActivityId)} ${staffName(sr.responsibleUserId)}`.toLowerCase();
      if (q && !text.includes(q)) return false;
      return true;
    });
  }, [db, query, statusFilter]);

  const openEdit = (sr: SupportRecord) => {
    setEditing(sr);
    setErrors({});
    setForm({
      participantId: sr.participantId,
      goalLabel: sr.goalLabel,
      preference: sr.preference,
      agreedActivityId: sr.agreedActivityId,
      reviewDate: sr.reviewDate,
      responsibleUserId: sr.responsibleUserId,
      status: sr.status,
      staffNotes: sr.staffNotes,
    });
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = supportRecordSchema.safeParse(form);
    if (!res.success) {
      const next: Record<string, string> = {};
      for (const issue of res.error.issues) {
        const k = String(issue.path[0] ?? 'form');
        if (!next[k]) next[k] = issue.message;
      }
      setErrors(next);
      return;
    }
    if (editing) {
      updateSupportRecord(editing.id, res.data, 'Updated goal label, preference, or review date.');
      if (selected?.id === editing.id) setSelected({ ...editing, ...res.data });
    } else {
      const created = addSupportRecord(res.data);
      setSelected(created);
    }
    setFormOpen(false);
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const headers = ['Ref ID', 'Participant', 'Goal Label', 'Preference', 'Agreed Activity', 'Review Date', 'Responsible Staff', 'Status'];
    const rows = filtered.map((sr) => [sr.refCode, pName(sr.participantId), sr.goalLabel, sr.preference, prgName(sr.agreedActivityId), sr.reviewDate, staffName(sr.responsibleUserId), sr.status]);
    if (type === 'csv') exportToCSV('leo-carecircle-support-records.csv', headers, rows);
    else exportToExcel('leo-carecircle-support-records.xlsx', 'SupportRecords', headers, rows);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Individual Support Records"
        description="Staff-entered fictional observations, routine preferences, and agreed centre activities. Never generates clinical care plans."
        badge={`${filtered.length} records`}
        actions={
          <>
            {canExport && (
              <>
                <Button variant="outline" size="sm" onClick={() => handleExport('csv')}><Download className="h-3.5 w-3.5" /> CSV</Button>
                <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}><Download className="h-3.5 w-3.5" /> Excel</Button>
              </>
            )}
            {canCreate && (
              <Button variant="primary" size="sm" onClick={() => { setEditing(null); setErrors({}); setForm(defaultForm()); setFormOpen(true); }}>
                <Plus className="h-3.5 w-3.5" /> New Support Record
              </Button>
            )}
          </>
        }
      />

      <DemoBanner compact />

      <div className="card-surface flex flex-col gap-3 rounded-2xl p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search participant, goal, activity…" className="input-base w-full pl-8 text-xs" />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-base text-xs">
            <option value="all">All Statuses</option>
            <option value="Draft">Draft</option>
            <option value="Active">Active</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Reviewed">Reviewed</option>
            <option value="Archived">Archived</option>
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 self-start">
          <button type="button" onClick={() => setView('cards')} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${view === 'cards' ? 'bg-peach-500 text-white' : 'text-[var(--text-secondary)]'}`}>
            <LayoutGrid className="h-3.5 w-3.5" /> Record Cards
          </button>
          <button type="button" onClick={() => setView('table')} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${view === 'table' ? 'bg-peach-500 text-white' : 'text-[var(--text-secondary)]'}`}>
            <List className="h-3.5 w-3.5" /> Table
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<ClipboardList className="h-6 w-6" />} title="No support records found" description="Create a staff-entered support record to link a participant with an agreed activity." />
      ) : view === 'cards' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((sr) => {
            const overdue = sr.reviewDate < todayISO() && sr.status !== 'Reviewed' && sr.status !== 'Archived';
            return (
              <div
                key={sr.id}
                className="card-surface flex flex-col justify-between rounded-2xl border-l-4 border-l-peach-400 p-4 transition hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300">{sr.refCode}</span>
                      <h3 className="text-sm font-bold text-navy-900 dark:text-peach-50">{pName(sr.participantId)}</h3>
                    </div>
                    <StatusBadge status={sr.status} />
                  </div>
                  <div className="mt-2 inline-block rounded-lg bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 dark:bg-teal-900/30 dark:text-teal-200">
                    {sr.goalLabel}
                  </div>
                  <p className="mt-2.5 text-xs text-[var(--text-secondary)] line-clamp-3">{sr.preference}</p>
                  <div className="mt-3 space-y-1 text-[11px] text-[var(--text-muted)]">
                    <div>Activity: <strong className="text-navy-800 dark:text-peach-100">{prgName(sr.agreedActivityId)}</strong></div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3 w-3" />
                      <span className={overdue ? 'font-bold text-rose-600' : ''}>
                        Review: {formatDate(sr.reviewDate)} {overdue ? '(Due)' : ''}
                      </span>
                    </div>
                    <div>Owner: {staffName(sr.responsibleUserId)} · v{sr.revisions.length}</div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                  {canEdit && <Button size="sm" variant="outline" onClick={() => openEdit(sr)}>Edit</Button>}
                  <Button size="sm" variant="secondary" onClick={() => { setSelected(sr); setReviewComment(''); }}>Review / Details</Button>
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
                  <th className="px-4 py-3 font-semibold">Participant</th>
                  <th className="px-4 py-3 font-semibold">Goal Label</th>
                  <th className="px-4 py-3 font-semibold">Agreed Activity</th>
                  <th className="px-4 py-3 font-semibold">Review Date</th>
                  <th className="px-4 py-3 font-semibold">Responsible</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((sr) => (
                  <tr key={sr.id} className="hover:bg-[var(--bg-surface)]">
                    <td className="px-4 py-3 font-bold text-teal-700">{sr.refCode}</td>
                    <td className="px-4 py-3 font-semibold">{pName(sr.participantId)}</td>
                    <td className="px-4 py-3">{sr.goalLabel}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{prgName(sr.agreedActivityId)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDate(sr.reviewDate)}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{staffName(sr.responsibleUserId)}</td>
                    <td className="px-4 py-3"><StatusBadge status={sr.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="ghost" onClick={() => setSelected(sr)}>Open</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? `Edit ${editing.refCode}` : 'New Individual Support Record'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Participant" required error={errors.participantId}>
              <select className="input-base w-full" value={form.participantId} onChange={(e) => setForm({ ...form, participantId: e.target.value })}>
                {db.participants.filter((p) => p.status !== 'Archived').map((p) => <option key={p.id} value={p.id}>{p.refCode} · {p.alias}</option>)}
              </select>
            </FormField>
            <FormField label="Staff-Entered Goal Label" required>
              <select className="input-base w-full" value={form.goalLabel} onChange={(e) => setForm({ ...form, goalLabel: e.target.value })}>
                {db.settings.dictionaries.goalLabels.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </FormField>
            <FormField label="Agreed Activity" required error={errors.agreedActivityId}>
              <select className="input-base w-full" value={form.agreedActivityId} onChange={(e) => setForm({ ...form, agreedActivityId: e.target.value })}>
                {db.programmes.filter((p) => p.status !== 'Archived').map((p) => <option key={p.id} value={p.id}>{p.refCode} · {p.name}</option>)}
              </select>
            </FormField>
            <FormField label="Review Date" required error={errors.reviewDate}>
              <input type="date" className="input-base w-full" value={form.reviewDate} onChange={(e) => setForm({ ...form, reviewDate: e.target.value })} />
            </FormField>
            <FormField label="Responsible Staff" required>
              <select className="input-base w-full" value={form.responsibleUserId} onChange={(e) => setForm({ ...form, responsibleUserId: e.target.value })}>
                {db.staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.roleLabel})</option>)}
              </select>
            </FormField>
            <FormField label="Status" required>
              <select className="input-base w-full" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as SupportRecordStatus })}>
                <option value="Draft">Draft</option>
                <option value="Active">Active</option>
                <option value="Pending Review">Pending Review</option>
                <option value="Reviewed">Reviewed</option>
                <option value="Archived">Archived</option>
              </select>
            </FormField>
          </div>
          <FormField label="Support Preference" required error={errors.preference}>
            <textarea rows={2} className="input-base w-full" value={form.preference} onChange={(e) => setForm({ ...form, preference: e.target.value })} placeholder="Non-clinical routine preference…" />
          </FormField>
          <FormField label="Staff-Entered Notes" required error={errors.staffNotes}>
            <textarea rows={3} className="input-base w-full" value={form.staffNotes} onChange={(e) => setForm({ ...form, staffNotes: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">{editing ? 'Save Revision' : 'Create Record'}</Button>
          </div>
        </form>
      </Modal>

      {/* Detail & Review Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => {
          setSelected(null);
          if (params.has('selected')) {
            params.delete('selected');
            setParams(params, { replace: true });
          }
        }}
        title={selected ? `${selected.refCode} · ${selected.goalLabel}` : ''}
        subtitle={selected ? `${pName(selected.participantId)} · ${prgName(selected.agreedActivityId)}` : ''}
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <StatusBadge status={selected.status} />
              {canEdit && <Button size="sm" variant="outline" onClick={() => openEdit(selected)}><Edit3 className="h-3.5 w-3.5" /> Edit</Button>}
            </div>
            <div className="rounded-xl bg-peach-50/70 p-3.5 border border-peach-200 dark:bg-navy-800/70 dark:border-navy-700">
              <div className="font-bold text-peach-900 dark:text-peach-200">Preference</div>
              <p className="mt-1">{selected.preference}</p>
            </div>
            <div className="rounded-xl bg-[var(--bg-surface)] p-3.5 border border-[var(--border-subtle)]">
              <div className="font-bold">Staff Notes</div>
              <p className="mt-1 text-[var(--text-secondary)]">{selected.staffNotes}</p>
              <p className="mt-2 text-[11px] text-[var(--text-muted)]">Responsible: {staffName(selected.responsibleUserId)} · Review date: {formatDate(selected.reviewDate)}</p>
            </div>

            {canApprove && (
              <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 dark:border-teal-800 dark:bg-teal-950/20 space-y-2.5">
                <div className="font-bold text-teal-900 dark:text-teal-200">Manual Review Action (Demo)</div>
                <textarea rows={2} className="input-base w-full" placeholder="Optional review comment…" value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} />
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="teal"
                    onClick={() => {
                      reviewSupportRecord(selected.id, 'approve', reviewComment);
                      setSelected({ ...selected, status: 'Reviewed' });
                      setReviewComment('');
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve / Mark Reviewed
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      reviewSupportRecord(selected.id, 'return', reviewComment);
                      setSelected({ ...selected, status: 'Draft' });
                      setReviewComment('');
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Return to Draft
                  </Button>
                </div>
              </div>
            )}

            <div className="rounded-xl border border-[var(--border-subtle)] p-3.5">
              <h4 className="mb-2 font-bold">Revision History ({selected.revisions.length})</h4>
              <div className="space-y-1.5">
                {selected.revisions.map((r) => (
                  <div key={r.version} className="flex flex-wrap justify-between gap-2 text-[var(--text-secondary)]">
                    <span><strong>v{r.version}</strong> — {r.summary}</span>
                    <span className="text-[10px] text-[var(--text-muted)]">{r.changedBy} · {formatDate(r.changedAt.slice(0, 10))}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
