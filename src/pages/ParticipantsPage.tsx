import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  Eye,
  Edit3,
  Archive,
  RotateCcw,
  Users,
  LayoutGrid,
  List,
  Phone,
  ShieldAlert,
} from 'lucide-react';
import { useCareCircleStore } from '@/store/useCareCircleStore';
import { hasPermission } from '@/lib/permissions';
import { participantSchema } from '@/lib/businessRules';
import { exportToCSV, exportToExcel } from '@/lib/exportUtils';
import {
  Button,
  ConfirmDialog,
  DemoBanner,
  EmptyState,
  FormField,
  Modal,
  PageHeader,
  StatusBadge,
} from '@/components/ui/Common';
import type { AgeBand, ConsentStatus, Participant, ParticipantStatus } from '@/types/domain';
import { formatDate, formatINR, todayISO } from '@/lib/utils';

type FormState = {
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
  tagsText: string;
  notes: string;
};

const emptyForm = (branchId: string, feePlanId: string, commPref: string): FormState => ({
  alias: '',
  ageBand: 'Junior (7–11)',
  guardianAlias: '',
  guardianPhone: '+91 98400 ',
  supportPreferenceNote: '',
  communicationPreference: commPref,
  consentRecord: 'Pending Review',
  consentExpiryDate: todayISO(),
  enrolmentDate: todayISO(),
  branchId,
  feePlanId,
  status: 'Onboarding',
  tagsText: '',
  notes: '',
});

export function ParticipantsPage() {
  const db = useCareCircleStore((s) => s.db);
  const addParticipant = useCareCircleStore((s) => s.addParticipant);
  const updateParticipant = useCareCircleStore((s) => s.updateParticipant);
  const archiveParticipant = useCareCircleStore((s) => s.archiveParticipant);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const role = db.settings.activeRole;
  const canCreate = hasPermission(role, 'participants', 'create');
  const canEdit = hasPermission(role, 'participants', 'edit');
  const canArchive = hasPermission(role, 'participants', 'archive');
  const canExport = hasPermission(role, 'participants', 'export');

  const [view, setView] = useState<'table' | 'cards'>('table');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [consentFilter, setConsentFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'refCode' | 'alias' | 'enrolmentDate'>('refCode');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Participant | null>(null);
  const [form, setForm] = useState<FormState>(() =>
    emptyForm(
      db.branches[0]?.id ?? 'br-chennai',
      db.feePlans[0]?.id ?? 'fp-half',
      db.settings.dictionaries.communicationPreferences[0] ?? 'Visual Schedule & Pictograms'
    )
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [selected, setSelected] = useState<Participant | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Participant | null>(null);

  useEffect(() => {
    const selId = params.get('selected');
    if (selId) {
      const found = db.participants.find((p) => p.id === selId);
      if (found) setSelected(found);
    }
    if (params.get('action') === 'new' && canCreate) {
      openCreate();
      params.delete('action');
      setParams(params, { replace: true });
    }
  }, [params, db.participants, canCreate]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.participants
      .filter((p) => {
        if (db.settings.activeBranchFilter !== 'all' && p.branchId !== db.settings.activeBranchFilter) return false;
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (consentFilter !== 'all' && p.consentRecord !== consentFilter) return false;
        if (q && !`${p.refCode} ${p.alias} ${p.guardianAlias} ${p.supportPreferenceNote} ${p.communicationPreference}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a[sortBy].localeCompare(b[sortBy]));
  }, [db.participants, db.settings.activeBranchFilter, query, statusFilter, consentFilter, sortBy]);

  const openCreate = () => {
    setEditing(null);
    setErrors({});
    setForm(
      emptyForm(
        db.branches[0]?.id ?? 'br-chennai',
        db.feePlans[0]?.id ?? 'fp-half',
        db.settings.dictionaries.communicationPreferences[0] ?? 'Visual Schedule & Pictograms'
      )
    );
    setFormOpen(true);
  };

  const openEdit = (p: Participant) => {
    setEditing(p);
    setErrors({});
    setForm({
      alias: p.alias,
      ageBand: p.ageBand,
      guardianAlias: p.guardianAlias,
      guardianPhone: p.guardianPhone,
      supportPreferenceNote: p.supportPreferenceNote,
      communicationPreference: p.communicationPreference,
      consentRecord: p.consentRecord,
      consentExpiryDate: p.consentExpiryDate,
      enrolmentDate: p.enrolmentDate,
      branchId: p.branchId,
      feePlanId: p.feePlanId,
      status: p.status,
      tagsText: p.tags.join(', '),
      notes: p.notes,
    });
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = participantSchema.safeParse(form);
    if (!res.success) {
      const next: Record<string, string> = {};
      for (const issue of res.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    const tags = form.tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (editing) {
      updateParticipant(
        editing.id,
        { ...res.data, ageBand: res.data.ageBand as AgeBand, tags, notes: form.notes },
        'Updated participant preferences and contact details.'
      );
      if (selected?.id === editing.id) {
        setSelected({ ...editing, ...res.data, ageBand: res.data.ageBand as AgeBand, tags, notes: form.notes });
      }
    } else {
      const created = addParticipant({
        ...res.data,
        ageBand: res.data.ageBand as AgeBand,
        tags,
        notes: form.notes,
      });
      setSelected(created);
    }
    setFormOpen(false);
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const headers = [
      'Ref ID',
      'Participant Alias',
      'Age Band',
      'Guardian Alias',
      'Contact Phone',
      'Communication Preference',
      'Support Preference Note',
      'Consent Record',
      'Enrolment Date',
      'Status',
    ];
    const rows = filtered.map((p) => [
      p.refCode,
      p.alias,
      p.ageBand,
      p.guardianAlias,
      p.guardianPhone,
      p.communicationPreference,
      p.supportPreferenceNote,
      p.consentRecord,
      p.enrolmentDate,
      p.status,
    ]);
    if (type === 'csv') exportToCSV('leo-carecircle-participants.csv', headers, rows);
    else exportToExcel('leo-carecircle-participants.xlsx', 'Participants', headers, rows);
  };

  const branchName = (id: string) => db.branches.find((b) => b.id === id)?.name ?? '—';
  const planName = (id: string) => db.feePlans.find((f) => f.id === id)?.name ?? '—';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Participants & Contacts"
        description="Fictional participant aliases, family liaison contacts, communication preferences, and consent tracking."
        badge={`${filtered.length} records`}
        actions={
          <>
            {canExport && (
              <>
                <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
                  <Download className="h-3.5 w-3.5" /> Excel
                </Button>
              </>
            )}
            {canCreate && (
              <Button variant="primary" size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> New Participant
              </Button>
            )}
          </>
        }
      />

      <DemoBanner compact />

      {/* Toolbar */}
      <div className="card-surface flex flex-col gap-3 rounded-2xl p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter alias, guardian, preference…"
              className="input-base w-full pl-8 text-xs"
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-base text-xs">
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Onboarding">Onboarding</option>
            <option value="On Hold">On Hold</option>
            <option value="Archived">Archived</option>
          </select>
          <select value={consentFilter} onChange={(e) => setConsentFilter(e.target.value)} className="input-base text-xs">
            <option value="all">All Consents</option>
            <option value="Signed (Demo)">Signed (Demo)</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Renewal Due">Renewal Due</option>
            <option value="Withdrawn">Withdrawn</option>
          </select>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="input-base text-xs">
            <option value="refCode">Sort: Ref ID</option>
            <option value="alias">Sort: Alias</option>
            <option value="enrolmentDate">Sort: Enrolment</option>
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-[var(--bg-surface)] p-1 border border-[var(--border-subtle)] self-start">
          <button
            type="button"
            onClick={() => setView('table')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${view === 'table' ? 'bg-navy-800 text-white dark:bg-peach-500' : 'text-[var(--text-secondary)]'}`}
          >
            <List className="h-3.5 w-3.5" /> Table
          </button>
          <button
            type="button"
            onClick={() => setView('cards')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${view === 'cards' ? 'bg-navy-800 text-white dark:bg-peach-500' : 'text-[var(--text-secondary)]'}`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> Cards
          </button>
        </div>
      </div>

      {/* Content */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No participants match your filters"
          description="Try clearing search criteria or register a new fictional participant."
          action={
            canCreate ? (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> Register Participant
              </Button>
            ) : undefined
          }
        />
      ) : view === 'table' ? (
        <div className="card-surface overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="px-4 py-3 font-semibold">Ref ID</th>
                  <th className="px-4 py-3 font-semibold">Participant Alias</th>
                  <th className="px-4 py-3 font-semibold">Age Band</th>
                  <th className="px-4 py-3 font-semibold">Guardian / Contact</th>
                  <th className="px-4 py-3 font-semibold">Communication</th>
                  <th className="px-4 py-3 font-semibold">Consent</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Enrolled</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-[var(--bg-surface)]">
                    <td className="px-4 py-3 font-bold text-teal-700 dark:text-teal-300 whitespace-nowrap">
                      {p.refCode}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setSelected(p)}
                        className="font-semibold text-navy-900 hover:text-teal-700 hover:underline dark:text-peach-50"
                      >
                        {p.alias}
                      </button>
                      <div className="text-[10px] text-[var(--text-muted)]">{branchName(p.branchId)}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[var(--text-secondary)]">{p.ageBand}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-navy-900 dark:text-peach-50">{p.guardianAlias}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">{p.guardianPhone}</div>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] max-w-[180px] truncate">
                      {p.communicationPreference}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.consentRecord} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[var(--text-secondary)]">
                      {formatDate(p.enrolmentDate)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => setSelected(p)} title="View details" className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]">
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {canEdit && (
                          <button type="button" onClick={() => openEdit(p)} title="Edit" className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]">
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canArchive && (
                          <button
                            type="button"
                            onClick={() => setArchiveTarget(p)}
                            title={p.status === 'Archived' ? 'Restore' : 'Archive'}
                            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                          >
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
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => (
            <div key={p.id} className="card-surface flex flex-col justify-between rounded-2xl p-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300">{p.refCode}</span>
                    <h3 className="text-base font-bold text-navy-900 dark:text-peach-50">{p.alias}</h3>
                    <p className="text-xs text-[var(--text-muted)]">{p.ageBand} · {branchName(p.branchId)}</p>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
                <p className="mt-3 rounded-xl bg-peach-50/70 p-2.5 text-xs text-navy-800 dark:bg-navy-800/70 dark:text-peach-100">
                  {p.supportPreferenceNote}
                </p>
                <div className="mt-3 space-y-1 text-xs text-[var(--text-secondary)]">
                  <div className="flex items-center gap-1.5">
                    <Phone className="h-3 w-3 text-teal-600" />
                    <span>{p.guardianAlias} · {p.guardianPhone}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <ShieldAlert className="h-3 w-3 text-peach-600" />
                    <span>Consent: </span>
                    <StatusBadge status={p.consentRecord} />
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                <span className="text-[11px] text-[var(--text-muted)]">{planName(p.feePlanId)}</span>
                <div className="flex gap-1.5">
                  <Button variant="outline" size="sm" onClick={() => setSelected(p)}>View</Button>
                  {canEdit && <Button variant="secondary" size="sm" onClick={() => openEdit(p)}>Edit</Button>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.refCode} · ${editing.alias}` : 'Register Fictional Participant'}
        subtitle="Administrative demo record only — never enter real names, diagnoses, or medical information."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Participant Alias" required error={errors.alias}>
              <input
                className="input-base w-full"
                placeholder="e.g., Kavya S. (Fictional)"
                value={form.alias}
                onChange={(e) => setForm({ ...form, alias: e.target.value })}
              />
            </FormField>
            <FormField label="Age Band" required error={errors.ageBand}>
              <select className="input-base w-full" value={form.ageBand} onChange={(e) => setForm({ ...form, ageBand: e.target.value as AgeBand })}>
                {db.settings.dictionaries.ageBands.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Guardian / Contact Alias" required error={errors.guardianAlias}>
              <input
                className="input-base w-full"
                placeholder="e.g., Priya S. (Parent)"
                value={form.guardianAlias}
                onChange={(e) => setForm({ ...form, guardianAlias: e.target.value })}
              />
            </FormField>
            <FormField label="Fictional Contact Number" required error={errors.guardianPhone}>
              <input
                className="input-base w-full"
                placeholder="+91 98400 10200"
                value={form.guardianPhone}
                onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
              />
            </FormField>
            <FormField label="Communication Preference" required error={errors.communicationPreference}>
              <select className="input-base w-full" value={form.communicationPreference} onChange={(e) => setForm({ ...form, communicationPreference: e.target.value })}>
                {db.settings.dictionaries.communicationPreferences.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Consent Record Status" required>
              <select className="input-base w-full" value={form.consentRecord} onChange={(e) => setForm({ ...form, consentRecord: e.target.value as ConsentStatus })}>
                <option value="Signed (Demo)">Signed (Demo)</option>
                <option value="Pending Review">Pending Review</option>
                <option value="Renewal Due">Renewal Due</option>
                <option value="Withdrawn">Withdrawn</option>
              </select>
            </FormField>
            <FormField label="Enrolment Date" required error={errors.enrolmentDate}>
              <input type="date" className="input-base w-full" value={form.enrolmentDate} onChange={(e) => setForm({ ...form, enrolmentDate: e.target.value })} />
            </FormField>
            <FormField label="Consent Review Date" required error={errors.consentExpiryDate}>
              <input type="date" className="input-base w-full" value={form.consentExpiryDate} onChange={(e) => setForm({ ...form, consentExpiryDate: e.target.value })} />
            </FormField>
            <FormField label="Branch" required>
              <select className="input-base w-full" value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                {db.branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Default Fee Plan" required>
              <select className="input-base w-full" value={form.feePlanId} onChange={(e) => setForm({ ...form, feePlanId: e.target.value })}>
                {db.feePlans.map((fp) => (
                  <option key={fp.id} value={fp.id}>{fp.name} ({formatINR(fp.cycleAmount)})</option>
                ))}
              </select>
            </FormField>
            <FormField label="Profile Status" required>
              <select className="input-base w-full" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ParticipantStatus })}>
                <option value="Onboarding">Onboarding</option>
                <option value="Active">Active</option>
                <option value="On Hold">On Hold</option>
                <option value="Archived">Archived</option>
              </select>
            </FormField>
            <FormField label="Tags (comma-separated)">
              <input className="input-base w-full" placeholder="Visual Cue, Music" value={form.tagsText} onChange={(e) => setForm({ ...form, tagsText: e.target.value })} />
            </FormField>
          </div>

          <FormField label="Support Preference Note" required error={errors.supportPreferenceNote}>
            <textarea
              rows={3}
              className="input-base w-full"
              placeholder="Staff-entered comfort and routine preferences (non-clinical)…"
              value={form.supportPreferenceNote}
              onChange={(e) => setForm({ ...form, supportPreferenceNote: e.target.value })}
            />
          </FormField>

          <FormField label="Administrative Notes">
            <textarea
              rows={2}
              className="input-base w-full"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </FormField>

          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">{editing ? 'Save Changes' : 'Register Participant'}</Button>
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
        title={selected ? `${selected.refCode} · ${selected.alias}` : ''}
        subtitle={selected ? `${selected.ageBand} · ${branchName(selected.branchId)}` : ''}
        size="xl"
      >
        {selected && (() => {
          const srList = db.supportRecords.filter((s) => s.participantId === selected.id);
          const attList = db.attendance.filter((a) => a.participantId === selected.id);
          const obsList = db.observations.filter((o) => o.participantId === selected.id);
          const invList = db.invoices.filter((i) => i.participantId === selected.id);
          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={selected.status} />
                  <StatusBadge status={selected.consentRecord} />
                  <span className="rounded-full bg-navy-100 px-2.5 py-0.5 text-xs font-medium text-navy-800 dark:bg-navy-800 dark:text-navy-100">
                    {planName(selected.feePlanId)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canEdit && <Button size="sm" variant="outline" onClick={() => { setFormOpen(true); openEdit(selected); }}>Edit Profile</Button>}
                  <Button size="sm" variant="teal" onClick={() => navigate(`/support-records?action=new&participant=${selected.id}`)}>+ Support Record</Button>
                  <Button size="sm" variant="secondary" onClick={() => navigate(`/attendance?action=new&participant=${selected.id}`)}>+ Log Attendance</Button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                <div className="rounded-xl bg-[var(--bg-surface)] p-3 border border-[var(--border-subtle)]">
                  <div className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">Guardian / Contact</div>
                  <div className="mt-1 font-semibold text-navy-900 dark:text-peach-50">{selected.guardianAlias}</div>
                  <div className="text-[var(--text-secondary)]">{selected.guardianPhone}</div>
                </div>
                <div className="rounded-xl bg-[var(--bg-surface)] p-3 border border-[var(--border-subtle)]">
                  <div className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">Communication</div>
                  <div className="mt-1 font-semibold text-navy-900 dark:text-peach-50">{selected.communicationPreference}</div>
                  <div className="text-[var(--text-secondary)]">Consent review: {formatDate(selected.consentExpiryDate)}</div>
                </div>
                <div className="rounded-xl bg-[var(--bg-surface)] p-3 border border-[var(--border-subtle)]">
                  <div className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">Enrolment</div>
                  <div className="mt-1 font-semibold text-navy-900 dark:text-peach-50">{formatDate(selected.enrolmentDate)}</div>
                  <div className="text-[var(--text-secondary)]">Updated {formatDate(selected.updatedAt.slice(0, 10))}</div>
                </div>
              </div>

              <div className="rounded-xl border border-peach-200 bg-peach-50/70 p-3.5 text-xs dark:border-peach-900/50 dark:bg-peach-950/20">
                <div className="font-bold text-peach-900 dark:text-peach-200">Support Preference Note</div>
                <p className="mt-1 text-navy-800 dark:text-peach-50">{selected.supportPreferenceNote}</p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-[var(--border-subtle)] p-3.5">
                  <div className="mb-2 flex items-center justify-between text-xs font-bold text-navy-900 dark:text-peach-50">
                    <span>Linked Support Records ({srList.length})</span>
                    <button type="button" onClick={() => navigate('/support-records')} className="text-[11px] font-medium text-teal-600 hover:underline">Open</button>
                  </div>
                  {srList.length === 0 ? <p className="text-xs text-[var(--text-muted)]">No support records linked yet.</p> : (
                    <div className="space-y-2">
                      {srList.map((sr) => (
                        <div key={sr.id} className="flex items-center justify-between rounded-lg bg-[var(--bg-surface)] px-2.5 py-2 text-xs">
                          <div><span className="font-bold text-teal-700">{sr.refCode}</span> · {sr.goalLabel}</div>
                          <StatusBadge status={sr.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] p-3.5">
                  <div className="mb-2 flex items-center justify-between text-xs font-bold text-navy-900 dark:text-peach-50">
                    <span>Attendance & Fees ({attList.length} logs · {invList.length} inv)</span>
                    <button type="button" onClick={() => navigate('/fees')} className="text-[11px] font-medium text-teal-600 hover:underline">Ledger</button>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {invList.slice(0, 3).map((inv) => (
                      <div key={inv.id} className="flex items-center justify-between rounded-lg bg-[var(--bg-surface)] px-2.5 py-2">
                        <span><strong>{inv.refCode}</strong> · {inv.feeCycleLabel}</span>
                        <span className="flex items-center gap-2">
                          <span className="font-semibold">{formatINR(inv.balance)} due</span>
                          <StatusBadge status={inv.status} />
                        </span>
                      </div>
                    ))}
                    {obsList.slice(0, 2).map((o) => (
                      <div key={o.id} className="flex items-center justify-between rounded-lg bg-[var(--bg-surface)] px-2.5 py-2">
                        <span className="truncate pr-2"><strong>{o.refCode}</strong> · {o.observationNote}</span>
                        <StatusBadge status={o.reviewStatus} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] p-3.5">
                <h4 className="mb-2 text-xs font-bold text-navy-900 dark:text-peach-50">Revision History</h4>
                <div className="space-y-1.5 text-xs">
                  {selected.revisions.map((r) => (
                    <div key={r.version} className="flex flex-wrap items-center justify-between gap-2 text-[var(--text-secondary)]">
                      <span><strong>v{r.version}</strong> — {r.summary}</span>
                      <span className="text-[11px] text-[var(--text-muted)]">{r.changedBy} · {formatDate(r.changedAt.slice(0, 10))}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (archiveTarget) archiveParticipant(archiveTarget.id, archiveTarget.status !== 'Archived');
        }}
        title={archiveTarget?.status === 'Archived' ? 'Restore Participant?' : 'Archive Participant?'}
        message={
          archiveTarget?.status === 'Archived'
            ? `Restore ${archiveTarget.alias} (${archiveTarget.refCode}) back to Active status?`
            : `Archive ${archiveTarget?.alias} (${archiveTarget?.refCode})? Historical attendance, support records, and fee invoices will be preserved.`
        }
        confirmLabel={archiveTarget?.status === 'Archived' ? 'Restore' : 'Archive'}
      />
    </div>
  );
}
