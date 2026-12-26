import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  ReceiptIndianRupee,
  Printer,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import { useCareCircleStore } from '@/store/useCareCircleStore';
import { hasPermission } from '@/lib/permissions';
import { invoiceSchema } from '@/lib/businessRules';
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
import type { FeeInvoice, PaymentEntry } from '@/types/domain';
import { formatDate, formatINR, todayISO } from '@/lib/utils';

export function FeesPage() {
  const db = useCareCircleStore((s) => s.db);
  const addInvoice = useCareCircleStore((s) => s.addInvoice);
  const recordPayment = useCareCircleStore((s) => s.recordPayment);
  const reverseInvoice = useCareCircleStore((s) => s.reverseInvoice);
  const [params, setParams] = useSearchParams();

  const role = db.settings.activeRole;
  const canCreate = hasPermission(role, 'fees', 'create');
  const canEdit = hasPermission(role, 'fees', 'edit');
  const canExport = hasPermission(role, 'fees', 'export');

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const [selected, setSelected] = useState<FeeInvoice | null>(null);
  const [reverseTarget, setReverseTarget] = useState<FeeInvoice | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Payment entry form inside detail modal
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentEntry['method']>('UPI (Demo)');
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState('');

  const defaultForm = () => {
    const plan = db.feePlans[0];
    return {
      participantId: db.participants[0]?.id || '',
      feePlanId: plan?.id || '',
      feeCycleLabel: 'December 2026',
      feeCycleNumber: 12,
      baseCharge: plan?.cycleAmount ?? 8500,
      additionalCharges: 0,
      discountAmount: 0,
      attendancePeriod: '01 Dec – 31 Dec 2026',
      sessionsRecorded: 16,
      programmeUtilisationPct: 80,
      dueDate: todayISO(),
      notes: '',
    };
  };
  const [form, setForm] = useState(defaultForm);

  useEffect(() => {
    const selId = params.get('selected');
    if (selId) {
      const f = db.invoices.find((i) => i.id === selId);
      if (f) setSelected(f);
    }
  }, [params, db.invoices]);

  // Keep selected invoice fresh from store
  const activeSelected = selected ? db.invoices.find((i) => i.id === selected.id) ?? null : null;

  const pName = (id: string) => db.participants.find((p) => p.id === id)?.alias ?? '—';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      const text = `${inv.refCode} ${pName(inv.participantId)} ${inv.planName} ${inv.feeCycleLabel} ${inv.status}`.toLowerCase();
      if (q && !text.includes(q)) return false;
      return true;
    });
  }, [db, query, statusFilter]);

  const summary = useMemo(() => {
    const valid = filtered.filter((i) => i.status !== 'Voided' && i.status !== 'Reversed');
    return {
      billed: valid.reduce((s, i) => s + i.totalCharge, 0),
      collected: valid.reduce((s, i) => s + i.paidAmount, 0),
      balance: valid.reduce((s, i) => s + i.balance, 0),
    };
  }, [filtered]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = invoiceSchema.safeParse(form);
    if (!res.success) {
      const next: Record<string, string> = {};
      for (const issue of res.error.issues) {
        const k = String(issue.path[0] ?? 'form');
        if (!next[k]) next[k] = issue.message;
      }
      setErrors(next);
      return;
    }
    const plan = db.feePlans.find((f) => f.id === res.data.feePlanId);
    const created = addInvoice({
      ...res.data,
      planName: plan?.name ?? 'Custom Plan',
      notes: res.data.notes ?? '',
      status: 'Posted',
    });
    setSelected(created);
    setFormOpen(false);
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSelected) return;
    setPayError('');
    const amt = Number(payAmount);
    const res = recordPayment(activeSelected.id, {
      date: todayISO(),
      amount: amt,
      method: payMethod,
      note: payNote || 'Local demo payment recorded',
    });
    if (!res.ok) {
      setPayError(res.error ?? 'Could not record payment.');
      return;
    }
    setPayAmount('');
    setPayNote('');
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const headers = ['Ref ID', 'Participant', 'Plan', 'Cycle', 'Base (INR)', 'Add-ons (INR)', 'Discount (INR)', 'Total (INR)', 'Paid (INR)', 'Balance (INR)', 'Utilisation %', 'Status'];
    const rows = filtered.map((i) => [i.refCode, pName(i.participantId), i.planName, i.feeCycleLabel, i.baseCharge, i.additionalCharges, i.discountAmount, i.totalCharge, i.paidAmount, i.balance, i.programmeUtilisationPct, i.status]);
    if (type === 'csv') exportToCSV('leo-carecircle-fees.csv', headers, rows);
    else exportToExcel('leo-carecircle-fees.xlsx', 'Fees', headers, rows);
  };

  if (!hasPermission(role, 'fees', 'view')) {
    return (
      <EmptyState
        icon={<ReceiptIndianRupee className="h-6 w-6" />}
        title="Fee Ledger Restricted for Current Role"
        description="Switch to Centre Director, Coordinator, or Family Liaison in the top-right Demo Role Switcher to inspect billing records."
      />
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Fees & Payments Ledger"
        description="INR demonstration billing, linked local payment entries, exact balance reconciliation, and printable DEMO receipts."
        badge={`${filtered.length} invoices`}
        actions={
          <>
            {canExport && (
              <>
                <Button variant="outline" size="sm" onClick={() => handleExport('csv')}><Download className="h-3.5 w-3.5" /> CSV</Button>
                <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}><Download className="h-3.5 w-3.5" /> Excel</Button>
              </>
            )}
            {canCreate && (
              <Button variant="primary" size="sm" onClick={() => { setErrors({}); setForm(defaultForm()); setFormOpen(true); }}>
                <Plus className="h-3.5 w-3.5" /> New Fee Invoice
              </Button>
            )}
          </>
        }
      />

      <DemoBanner compact />

      {/* Totals Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="card-surface rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Total Billed (Filtered)</p>
          <p className="mt-1 text-2xl font-extrabold text-navy-900 dark:text-peach-50">{formatINR(summary.billed)}</p>
        </div>
        <div className="card-surface rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Collected (Demo Payments)</p>
          <p className="mt-1 text-2xl font-extrabold text-teal-700 dark:text-teal-300">{formatINR(summary.collected)}</p>
        </div>
        <div className="card-surface rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Outstanding Balance</p>
          <p className="mt-1 text-2xl font-extrabold text-peach-600 dark:text-peach-300">{formatINR(summary.balance)}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="card-surface flex flex-wrap items-center gap-2 rounded-2xl p-3.5">
        <div className="relative min-w-[200px] flex-1 max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search invoice, participant, plan…" className="input-base w-full pl-8 text-xs" />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-base text-xs">
          <option value="all">All Statuses</option>
          <option value="Draft">Draft</option>
          <option value="Posted">Posted</option>
          <option value="Partially Paid">Partially Paid</option>
          <option value="Paid">Paid</option>
          <option value="Overdue">Overdue</option>
          <option value="Reversed">Reversed</option>
        </select>
      </div>

      <div className="card-surface overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
              <tr className="border-b border-[var(--border-subtle)]">
                <th className="px-4 py-3 font-semibold">Ref ID</th>
                <th className="px-4 py-3 font-semibold">Participant</th>
                <th className="px-4 py-3 font-semibold">Plan & Cycle</th>
                <th className="px-4 py-3 font-semibold text-right">Charge</th>
                <th className="px-4 py-3 font-semibold text-right">Paid</th>
                <th className="px-4 py-3 font-semibold text-right">Balance</th>
                <th className="px-4 py-3 font-semibold">Utilisation</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.map((inv) => (
                <tr key={inv.id} className="hover:bg-[var(--bg-surface)]">
                  <td className="px-4 py-3 font-bold text-teal-700 dark:text-teal-300">{inv.refCode}</td>
                  <td className="px-4 py-3 font-semibold">{pName(inv.participantId)}</td>
                  <td className="px-4 py-3">
                    <div>{inv.planName}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">{inv.feeCycleLabel}</div>
                  </td>
                  <td className="px-4 py-3 text-right font-medium whitespace-nowrap">{formatINR(inv.totalCharge)}</td>
                  <td className="px-4 py-3 text-right text-teal-700 dark:text-teal-300 whitespace-nowrap">{formatINR(inv.paidAmount)}</td>
                  <td className="px-4 py-3 text-right font-bold whitespace-nowrap">{formatINR(inv.balance)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{inv.programmeUtilisationPct}%</td>
                  <td className="px-4 py-3"><StatusBadge status={inv.status} /></td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button size="sm" variant="secondary" onClick={() => { setSelected(inv); setPayAmount(inv.balance > 0 ? String(inv.balance) : ''); setPayError(''); }}>
                        <Wallet className="h-3 w-3" /> Open
                      </Button>
                      {canEdit && inv.status !== 'Reversed' && (
                        <button type="button" title="Reverse invoice" onClick={() => setReverseTarget(inv)} className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600">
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

      {/* Create Invoice Modal */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="Create Fee Invoice (INR Demo)">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Participant" required>
              <select
                className="input-base w-full"
                value={form.participantId}
                onChange={(e) => {
                  const p = db.participants.find((x) => x.id === e.target.value);
                  const fp = db.feePlans.find((f) => f.id === p?.feePlanId);
                  setForm({
                    ...form,
                    participantId: e.target.value,
                    feePlanId: fp?.id ?? form.feePlanId,
                    baseCharge: fp?.cycleAmount ?? form.baseCharge,
                  });
                }}
              >
                {db.participants.filter((p) => p.status !== 'Archived').map((p) => <option key={p.id} value={p.id}>{p.refCode} · {p.alias}</option>)}
              </select>
            </FormField>
            <FormField label="Fee Plan" required>
              <select
                className="input-base w-full"
                value={form.feePlanId}
                onChange={(e) => {
                  const fp = db.feePlans.find((f) => f.id === e.target.value);
                  setForm({ ...form, feePlanId: e.target.value, baseCharge: fp?.cycleAmount ?? form.baseCharge });
                }}
              >
                {db.feePlans.map((fp) => <option key={fp.id} value={fp.id}>{fp.name} ({formatINR(fp.cycleAmount)})</option>)}
              </select>
            </FormField>
            <FormField label="Fee Cycle Label" required error={errors.feeCycleLabel}>
              <input className="input-base w-full" value={form.feeCycleLabel} onChange={(e) => setForm({ ...form, feeCycleLabel: e.target.value })} />
            </FormField>
            <FormField label="Due Date" required>
              <input type="date" className="input-base w-full" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </FormField>
            <FormField label="Base Charge (INR)" required error={errors.baseCharge}>
              <input type="number" min={0} className="input-base w-full" value={form.baseCharge} onChange={(e) => setForm({ ...form, baseCharge: Number(e.target.value) })} />
            </FormField>
            <FormField label="Additional Charges (INR)">
              <input type="number" min={0} className="input-base w-full" value={form.additionalCharges} onChange={(e) => setForm({ ...form, additionalCharges: Number(e.target.value) })} />
            </FormField>
            <FormField label="Discount (INR)">
              <input type="number" min={0} className="input-base w-full" value={form.discountAmount} onChange={(e) => setForm({ ...form, discountAmount: Number(e.target.value) })} />
            </FormField>
            <FormField label="Programme Utilisation (%)">
              <input type="number" min={0} max={100} className="input-base w-full" value={form.programmeUtilisationPct} onChange={(e) => setForm({ ...form, programmeUtilisationPct: Number(e.target.value) })} />
            </FormField>
          </div>
          <div className="rounded-xl bg-teal-50 p-3 text-xs font-bold text-teal-900 dark:bg-teal-950/30 dark:text-teal-200">
            Computed Total: {formatINR(Math.max(0, form.baseCharge + form.additionalCharges - form.discountAmount))}
          </div>
          <FormField label="Notes">
            <textarea rows={2} className="input-base w-full" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Invoice</Button>
          </div>
        </form>
      </Modal>

      {/* Detail, Payment Entry & Printable Receipt Modal */}
      <Modal
        open={Boolean(activeSelected)}
        onClose={() => {
          setSelected(null);
          if (params.has('selected')) {
            params.delete('selected');
            setParams(params, { replace: true });
          }
        }}
        title={activeSelected ? `${activeSelected.refCode} · ${pName(activeSelected.participantId)}` : ''}
        subtitle={activeSelected ? `${activeSelected.planName} · ${activeSelected.feeCycleLabel}` : ''}
        size="lg"
      >
        {activeSelected && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={activeSelected.status} />
              <Button size="sm" variant="secondary" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Print DEMO Receipt
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
              <div><span className="text-[10px] uppercase text-[var(--text-muted)]">Total Charge</span><div className="text-base font-extrabold">{formatINR(activeSelected.totalCharge)}</div></div>
              <div><span className="text-[10px] uppercase text-[var(--text-muted)]">Paid</span><div className="text-base font-extrabold text-teal-700">{formatINR(activeSelected.paidAmount)}</div></div>
              <div><span className="text-[10px] uppercase text-[var(--text-muted)]">Balance Due</span><div className="text-base font-extrabold text-peach-600">{formatINR(activeSelected.balance)}</div></div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] p-3.5">
              <h4 className="mb-2 font-bold">Linked Payment Entries ({activeSelected.payments.length})</h4>
              {activeSelected.payments.length === 0 ? (
                <p className="text-[var(--text-muted)]">No demo payments recorded yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {activeSelected.payments.map((p) => (
                    <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-surface)] px-3 py-2">
                      <span><strong>{p.refCode}</strong> · {p.method} · {formatDate(p.date)}</span>
                      <span className="font-bold text-teal-700">{formatINR(p.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {canEdit && activeSelected.balance > 0 && activeSelected.status !== 'Reversed' && (
              <form onSubmit={handleRecordPayment} className="rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 space-y-3 dark:border-teal-800 dark:bg-teal-950/20">
                <div className="font-bold text-teal-900 dark:text-teal-200">Record Local Demo Payment (No Real Charge)</div>
                {payError && <p className="text-xs font-semibold text-rose-600">{payError}</p>}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <FormField label={`Amount (Max ${formatINR(activeSelected.balance)})`} required>
                    <input type="number" min={1} max={activeSelected.balance} className="input-base w-full" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
                  </FormField>
                  <FormField label="Payment Method (Demo)">
                    <select className="input-base w-full" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentEntry['method'])}>
                      <option value="UPI (Demo)">UPI (Demo)</option>
                      <option value="Bank Transfer (Demo)">Bank Transfer (Demo)</option>
                      <option value="Cash (Demo)">Cash (Demo)</option>
                      <option value="Cheque (Demo)">Cheque (Demo)</option>
                    </select>
                  </FormField>
                </div>
                <FormField label="Receipt Note">
                  <input className="input-base w-full" value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="Optional reference…" />
                </FormField>
                <Button type="submit" size="sm" variant="teal">Record Demo Payment</Button>
              </form>
            )}

            <p className="text-[10px] text-[var(--text-muted)]">{db.settings.printFooterNote} · Powered by Legendary One</p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        onConfirm={() => reverseTarget && reverseInvoice(reverseTarget.id, 'Manual reversal')}
        title="Reverse Invoice?"
        message={`Mark ${reverseTarget?.refCode} as Reversed? The record remains preserved in the ledger and audit log.`}
        confirmLabel="Reverse"
        danger
      />
    </div>
  );
}
