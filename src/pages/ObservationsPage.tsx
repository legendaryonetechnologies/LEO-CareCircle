import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  Columns3,
  List,
  CheckCircle2,
  RotateCcw,
  Printer,
  MessageSquareHeart,
} from 'lucide-react';
import { useCareCircleStore } from '@/store/useCareCircleStore';
import { hasPermission } from '@/lib/permissions';
import { observationSchema } from '@/lib/businessRules';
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
import type { ObservationReviewStatus, ObservationUpdate } from '@/types/domain';
import { formatDate, todayISO } from '@/lib/utils';

const KANBAN_COLS: ObservationReviewStatus[] = [
  'Draft',
  'Pending Review',
  'Returned for Edit',
  'Approved (Demo)',
  'Acknowledged (Demo)',
];

export function ObservationsPage() {
  const db = useCareCircleStore((s) => s.db);
  const addObservation = useCareCircleStore((s) => s.addObservation);
  const updateObservation = useCareCircleStore((s) => s.updateObservation);
  const reviewObservation = useCareCircleStore((s) => s.reviewObservation);
  const [params, setParams] = useSearchParams();

  const role = db.settings.activeRole;
  const canCreate = hasPermission(role, 'observations', 'create');
  const canEdit = hasPermission(role, 'observations', 'edit');
  const canApprove = hasPermission(role, 'observations', 'approve');
  const canExport = hasPermission(role, 'observations', 'export');

  const [view, setView] = useState<'kanban' | 'table'>('kanban');
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ObservationUpdate | null>(null);
  const [selected, setSelected] = useState<ObservationUpdate | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const defaultForm = () => ({
    participantId: db.participants[0]?.id || '',
    date: todayISO(),
    programmeId: db.programmes[0]?.id || '',
    staffId: db.staff[0]?.id || '',
    observationNote: '',
    draftUpdateDate: todayISO(),
    draftUpdateMessage: 'DEMO UPDATE: ',
    reviewStatus: 'Draft' as ObservationReviewStatus,
    acknowledgementNote: '',
  });
  const [form, setForm] = useState(defaultForm);

  useEffect(() => {
    const selId = params.get('selected');
    if (selId) {
      const f = db.observations.find((o) => o.id === selId);
      if (f) setSelected(f);
    }
    if (params.get('action') === 'new' && canCreate) {
      setEditing(null);
      setForm(defaultForm());
      setFormOpen(true);
      params.delete('action');
      setParams(params, { replace: true });
    }
  }, [params, db.observations, canCreate]);

  const pName = (id: string) => db.participants.find((p) => p.id === id)?.alias ?? '—';
  const prgName = (id: string) => db.programmes.find((p) => p.id === id)?.name ?? '—';
  const sName = (id: string) => db.staff.find((s) => s.id === id)?.name ?? '—';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.observations.filter((o) => {
      const text = `${o.refCode} ${pName(o.participantId)} ${prgName(o.programmeId)} ${o.observationNote} ${o.reviewStatus}`.toLowerCase();
      if (q && !text.includes(q)) return false;
      return true;
    });
  }, [db, query]);

  const openEdit = (o: ObservationUpdate) => {
    setEditing(o);
    setErrors({});
    setForm({
      participantId: o.participantId,
      date: o.date,
      programmeId: o.programmeId,
      staffId: o.staffId,
      observationNote: o.observationNote,
      draftUpdateDate: o.draftUpdateDate,
      draftUpdateMessage: o.draftUpdateMessage,
      reviewStatus: o.reviewStatus,
      acknowledgementNote: o.acknowledgementNote,
    });
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = observationSchema.safeParse(form);
    if (!res.success) {
      const next: Record<string, string> = {};
      for (const issue of res.error.issues) {
        const k = String(issue.path[0] ?? 'form');
        if (!next[k]) next[k] = issue.message;
      }
      setErrors(next);
      return;
    }
    const payload = { ...res.data, acknowledgementNote: res.data.acknowledgementNote ?? '' };
    if (editing) {
      updateObservation(editing.id, payload, 'Edited observation & draft update text.');
      if (selected?.id === editing.id) setSelected({ ...editing, ...payload });
    } else {
      const created = addObservation(payload);
      setSelected(created);
    }
    setFormOpen(false);
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const headers = ['Ref ID', 'Date', 'Participant', 'Activity', 'Staff', 'Observation Note', 'Draft Update Date', 'Review Status'];
    const rows = filtered.map((o) => [o.refCode, o.date, pName(o.participantId), prgName(o.programmeId), sName(o.staffId), o.observationNote, o.draftUpdateDate, o.reviewStatus]);
    if (type === 'csv') exportToCSV('leo-carecircle-observations.csv', headers, rows);
    else exportToExcel('leo-carecircle-observations.xlsx', 'Observations', headers, rows);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Observations & Family Updates"
        description="Author-reviewed local drafts and handover cards. Simulated workflow only — no SMS, email, or external messaging is ever sent."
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
                <Plus className="h-3.5 w-3.5" /> New Observation
              </Button>
            )}
          </>
        }
      />

      <DemoBanner compact />

      <div className="card-surface flex flex-col gap-3 rounded-2xl p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative min-w-[200px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search participant, activity, note…" className="input-base w-full pl-8 text-xs" />
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 self-start">
          <button type="button" onClick={() => setView('kanban')} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${view === 'kanban' ? 'bg-teal-600 text-white' : 'text-[var(--text-secondary)]'}`}>
            <Columns3 className="h-3.5 w-3.5" /> Review Board
          </button>
          <button type="button" onClick={() => setView('table')} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${view === 'table' ? 'bg-teal-600 text-white' : 'text-[var(--text-secondary)]'}`}>
            <List className="h-3.5 w-3.5" /> Table
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<MessageSquareHeart className="h-6 w-6" />} title="No observations yet" description="Draft a daily activity observation to start the local review flow." />
      ) : view === 'kanban' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {KANBAN_COLS.map((col) => {
            const items = filtered.filter((o) => o.reviewStatus === col);
            return (
              <div key={col} className="card-surface flex flex-col rounded-2xl p-3">
                <div className="mb-3 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                  <span className="text-[11px] font-bold text-navy-900 dark:text-peach-50">{col}</span>
                  <span className="rounded-full bg-peach-100 px-2 py-0.5 text-[10px] font-bold text-peach-800 dark:bg-navy-800 dark:text-peach-200">{items.length}</span>
                </div>
                <div className="space-y-2.5 flex-1">
                  {items.length === 0 ? (
                    <p className="py-6 text-center text-[11px] text-[var(--text-muted)]">Empty</p>
                  ) : (
                    items.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => { setSelected(o); setReviewNote(o.acknowledgementNote || ''); }}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-left transition hover:border-teal-400"
                      >
                        <div className="flex items-center justify-between text-[10px] font-bold text-teal-700 dark:text-teal-300">
                          <span>{o.refCode}</span>
                          <span>{formatDate(o.date, 'dd MMM')}</span>
                        </div>
                        <div className="mt-1 text-xs font-bold text-navy-900 dark:text-peach-50">{pName(o.participantId)}</div>
                        <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-secondary)]">{o.observationNote}</p>
                        <div className="mt-2 text-[10px] text-[var(--text-muted)]">{prgName(o.programmeId)}</div>
                      </button>
                    ))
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
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Participant</th>
                  <th className="px-4 py-3 font-semibold">Activity</th>
                  <th className="px-4 py-3 font-semibold">Staff</th>
                  <th className="px-4 py-3 font-semibold">Review Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((o) => (
                  <tr key={o.id} className="hover:bg-[var(--bg-surface)]">
                    <td className="px-4 py-3 font-bold text-teal-700">{o.refCode}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDate(o.date)}</td>
                    <td className="px-4 py-3 font-semibold">{pName(o.participantId)}</td>
                    <td className="px-4 py-3">{prgName(o.programmeId)}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{sName(o.staffId)}</td>
                    <td className="px-4 py-3"><StatusBadge status={o.reviewStatus} /></td>
                    <td className="px-4 py-3 text-right"><Button size="sm" variant="ghost" onClick={() => setSelected(o)}>Open</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? `Edit ${editing.refCode}` : 'New Observation & Draft Family Update'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Participant" required>
              <select className="input-base w-full" value={form.participantId} onChange={(e) => setForm({ ...form, participantId: e.target.value })}>
                {db.participants.filter((p) => p.status !== 'Archived').map((p) => <option key={p.id} value={p.id}>{p.refCode} · {p.alias}</option>)}
              </select>
            </FormField>
            <FormField label="Activity" required>
              <select className="input-base w-full" value={form.programmeId} onChange={(e) => setForm({ ...form, programmeId: e.target.value })}>
                {db.programmes.filter((p) => p.status !== 'Archived').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </FormField>
            <FormField label="Observation Date" required>
              <input type="date" className="input-base w-full" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </FormField>
            <FormField label="Draft Update Date" required>
              <input type="date" className="input-base w-full" value={form.draftUpdateDate} onChange={(e) => setForm({ ...form, draftUpdateDate: e.target.value })} />
            </FormField>
            <FormField label="Staff Author" required>
              <select className="input-base w-full" value={form.staffId} onChange={(e) => setForm({ ...form, staffId: e.target.value })}>
                {db.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </FormField>
            <FormField label="Review Status" required>
              <select className="input-base w-full" value={form.reviewStatus} onChange={(e) => setForm({ ...form, reviewStatus: e.target.value as ObservationReviewStatus })}>
                <option value="Draft">Draft</option>
                <option value="Pending Review">Pending Review</option>
                <option value="Returned for Edit">Returned for Edit</option>
                <option value="Approved (Demo)">Approved (Demo)</option>
                <option value="Acknowledged (Demo)">Acknowledged (Demo)</option>
              </select>
            </FormField>
          </div>
          <FormField label="Observation Note (Non-Clinical)" required error={errors.observationNote}>
            <textarea rows={3} className="input-base w-full" value={form.observationNote} onChange={(e) => setForm({ ...form, observationNote: e.target.value })} placeholder="Factual activity participation note…" />
          </FormField>
          <FormField label="Draft Family Update Message (Local Demo Card)" required error={errors.draftUpdateMessage}>
            <textarea rows={3} className="input-base w-full" value={form.draftUpdateMessage} onChange={(e) => setForm({ ...form, draftUpdateMessage: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">{editing ? 'Save Changes' : 'Save Draft'}</Button>
          </div>
        </form>
      </Modal>

      {/* Detail & Printable DEMO Card Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => {
          setSelected(null);
          if (params.has('selected')) {
            params.delete('selected');
            setParams(params, { replace: true });
          }
        }}
        title={selected ? `${selected.refCode} · Family Update Preview (DEMO)` : ''}
        subtitle="No external email, SMS, or WhatsApp message is transmitted."
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={selected.reviewStatus} />
              <div className="flex gap-2">
                {canEdit && <Button size="sm" variant="outline" onClick={() => openEdit(selected)}>Edit</Button>}
                <Button size="sm" variant="secondary" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" /> Print DEMO Card</Button>
              </div>
            </div>

            <div className="rounded-2xl border-2 border-dashed border-peach-300 bg-peach-50/70 p-4 dark:border-peach-700 dark:bg-navy-800/80">
              <div className="flex items-center justify-between border-b border-peach-200 pb-2 dark:border-navy-600">
                <strong className="text-navy-900 dark:text-peach-50">{db.settings.centreName}</strong>
                <span className="rounded bg-peach-500 px-2 py-0.5 text-[10px] font-bold text-white">DEMO UPDATE</span>
              </div>
              <p className="mt-2 font-semibold">Participant: {pName(selected.participantId)} · {prgName(selected.programmeId)}</p>
              <p className="mt-2 leading-relaxed text-navy-900 dark:text-peach-50">{selected.draftUpdateMessage}</p>
              <p className="mt-3 text-[10px] text-[var(--text-muted)]">
                Prepared by {sName(selected.staffId)} on {formatDate(selected.draftUpdateDate)} · {db.settings.printFooterNote}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="font-bold">Internal Staff Observation Note</div>
              <p className="mt-1 text-[var(--text-secondary)]">{selected.observationNote}</p>
            </div>

            {canApprove && (
              <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 dark:border-teal-800 dark:bg-teal-950/20 space-y-2.5">
                <div className="font-bold text-teal-900 dark:text-teal-200">Review & Local Acknowledgement</div>
                <textarea rows={2} className="input-base w-full" placeholder="Acknowledgement or edit note…" value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="teal" onClick={() => { reviewObservation(selected.id, 'Approved (Demo)', reviewNote || 'Approved for local demo handover.'); setSelected({ ...selected, reviewStatus: 'Approved (Demo)' }); }}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve (Demo)
                  </Button>
                  <Button size="sm" variant="primary" onClick={() => { reviewObservation(selected.id, 'Acknowledged (Demo)', reviewNote || 'Acknowledged locally.'); setSelected({ ...selected, reviewStatus: 'Acknowledged (Demo)' }); }}>
                    Mark Acknowledged
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => { reviewObservation(selected.id, 'Returned for Edit', reviewNote || 'Please clarify wording.'); setSelected({ ...selected, reviewStatus: 'Returned for Edit' }); }}>
                    <RotateCcw className="h-3.5 w-3.5" /> Return for Edit
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
