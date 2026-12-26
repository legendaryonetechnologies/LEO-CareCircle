import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Save,
  Download,
  Upload,
  RotateCcw,
  ShieldCheck,
  Building2,
  History,
  Database,
  CheckCircle2,
} from 'lucide-react';
import { useCareCircleStore } from '@/store/useCareCircleStore';
import { ROLE_LIST, type ModuleKey, type PermissionAction } from '@/lib/permissions';
import { validateDatabaseBackup } from '@/lib/businessRules';
import { Button, ConfirmDialog, DemoBanner, FormField, PageHeader } from '@/components/ui/Common';
import { downloadTextFile, formatDateTime, formatINR } from '@/lib/utils';

type TabKey = 'profile' | 'roles' | 'data' | 'audit';

const MATRIX_MODULES: ModuleKey[] = ['dashboard', 'participants', 'programmes', 'support', 'attendance', 'observations', 'fees', 'reports', 'settings'];
const MATRIX_ACTIONS: PermissionAction[] = ['view', 'create', 'edit', 'approve', 'archive', 'export', 'settings'];

export function SettingsPage() {
  const db = useCareCircleStore((s) => s.db);
  const updateSettings = useCareCircleStore((s) => s.updateSettings);
  const setActiveRole = useCareCircleStore((s) => s.setActiveRole);
  const restoreDatabase = useCareCircleStore((s) => s.restoreDatabase);
  const resetDemoData = useCareCircleStore((s) => s.resetDemoData);
  const [params] = useSearchParams();

  const [tab, setTab] = useState<TabKey>(
    params.get('tab') === 'audit' ? 'audit' : params.get('tab') === 'data' ? 'data' : 'profile'
  );

  const [centreName, setCentreName] = useState(db.settings.centreName);
  const [phone, setPhone] = useState(db.settings.phone);
  const [email, setEmail] = useState(db.settings.email);
  const [address, setAddress] = useState(db.settings.address);
  const [workingHours, setWorkingHours] = useState(db.settings.workingHours);
  const [defaultCap, setDefaultCap] = useState(db.settings.defaultSessionCapacity);
  const [printFooterNote, setPrintFooterNote] = useState(db.settings.printFooterNote);

  const [resetOpen, setResetOpen] = useState(false);
  const [restorePreview, setRestorePreview] = useState<{ raw: unknown; summary: string } | null>(null);
  const [restoreErrors, setRestoreErrors] = useState<string[]>([]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      centreName: centreName.trim() || db.settings.centreName,
      phone,
      email,
      address,
      workingHours,
      defaultSessionCapacity: Math.max(1, Number(defaultCap) || 8),
      printFooterNote,
    });
  };

  const handleExportBackup = () => {
    downloadTextFile(
      `leo-carecircle-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(db, null, 2),
      'application/json'
    );
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreErrors([]);
    setRestorePreview(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const check = validateDatabaseBackup(parsed);
        if (!check.valid || !check.data) {
          setRestoreErrors(check.errors);
          return;
        }
        setRestorePreview({
          raw: parsed,
          summary: `${check.data.participants.length} participants, ${check.data.programmes.length} programmes, ${check.data.attendance.length} attendance logs, ${check.data.invoices.length} invoices.`,
        });
      } catch {
        setRestoreErrors(['Invalid JSON file. Existing data was not modified.']);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings, Roles & Local Data"
        description="Configure centre profile, inspect simulated role permissions, back up or restore validated JSON snapshots, and review audit history."
        badge="LOCAL STORAGE"
      />

      <DemoBanner compact />

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'profile', label: 'Centre Profile & Rules', icon: Building2 },
          { id: 'roles', label: 'Roles & Permissions', icon: ShieldCheck },
          { id: 'data', label: 'Backup, Restore & Reset', icon: Database },
          { id: 'audit', label: `Audit History (${db.activityLog.length})`, icon: History },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as TabKey)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                tab === t.id
                  ? 'bg-navy-800 text-white dark:bg-peach-500'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'profile' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <form onSubmit={handleSaveProfile} className="card-surface rounded-2xl p-5 space-y-4 lg:col-span-2">
            <h2 className="text-sm font-bold text-navy-900 dark:text-peach-50">Business Profile (Reflected in Print/PDF)</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Centre Display Name">
                <input className="input-base w-full" value={centreName} onChange={(e) => setCentreName(e.target.value)} />
              </FormField>
              <FormField label="Working Hours">
                <input className="input-base w-full" value={workingHours} onChange={(e) => setWorkingHours(e.target.value)} />
              </FormField>
              <FormField label="Demo Contact Phone">
                <input className="input-base w-full" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </FormField>
              <FormField label="Demo Contact Email">
                <input className="input-base w-full" value={email} onChange={(e) => setEmail(e.target.value)} />
              </FormField>
              <FormField label="Default Session Capacity">
                <input type="number" min={1} max={40} className="input-base w-full" value={defaultCap} onChange={(e) => setDefaultCap(Number(e.target.value))} />
              </FormField>
              <FormField label="Currency (Demo)">
                <input className="input-base w-full" value="INR (₹)" disabled />
              </FormField>
            </div>
            <FormField label="Address">
              <textarea rows={2} className="input-base w-full" value={address} onChange={(e) => setAddress(e.target.value)} />
            </FormField>
            <FormField label="Printable Footer Notice">
              <textarea rows={2} className="input-base w-full" value={printFooterNote} onChange={(e) => setPrintFooterNote(e.target.value)} />
            </FormField>
            <div className="flex justify-end">
              <Button type="submit" variant="primary"><Save className="h-3.5 w-3.5" /> Save Settings</Button>
            </div>
          </form>

          <div className="card-surface rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-navy-900 dark:text-peach-50">Branches & Fee Plans</h2>
            <div className="space-y-2 text-xs">
              {db.branches.map((b) => (
                <div key={b.id} className="rounded-xl bg-[var(--bg-surface)] p-3 border border-[var(--border-subtle)]">
                  <div className="font-bold">{b.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{b.city} · {b.rooms.length} rooms</div>
                </div>
              ))}
            </div>
            <div className="space-y-2 text-xs pt-2 border-t border-[var(--border-subtle)]">
              <div className="font-bold">Configured Demo Fee Plans</div>
              {db.feePlans.map((fp) => (
                <div key={fp.id} className="flex items-center justify-between rounded-lg bg-[var(--bg-surface)] px-3 py-2">
                  <span>{fp.name}</span>
                  <strong className="text-teal-700">{formatINR(fp.cycleAmount)}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'roles' && (
        <div className="space-y-4">
          <div className="card-surface rounded-2xl p-5">
            <h2 className="mb-1 text-sm font-bold">Demo Role Permission Matrix</h2>
            <p className="mb-4 text-xs text-[var(--text-muted)]">
              Frontend-only simulated permissions for demonstration. Not production authentication or security.
            </p>
            <div className="mb-4 flex flex-wrap gap-2">
              {ROLE_LIST.map((r) => (
                <Button
                  key={r.key}
                  size="sm"
                  variant={db.settings.activeRole === r.key ? 'teal' : 'outline'}
                  onClick={() => setActiveRole(r.key)}
                >
                  {r.label}
                </Button>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-elevated)] text-[11px] uppercase text-[var(--text-muted)]">
                  <tr className="border-b border-[var(--border-subtle)]">
                    <th className="px-3 py-2.5 font-semibold">Module</th>
                    {MATRIX_ACTIONS.map((a) => (
                      <th key={a} className="px-3 py-2.5 text-center font-semibold">{a}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {MATRIX_MODULES.map((m) => {
                    const activeDef = ROLE_LIST.find((r) => r.key === db.settings.activeRole)!;
                    const allowed = activeDef.permissions[m] ?? [];
                    return (
                      <tr key={m}>
                        <td className="px-3 py-2.5 font-semibold capitalize">{m}</td>
                        {MATRIX_ACTIONS.map((a) => (
                          <td key={a} className="px-3 py-2.5 text-center">
                            {allowed.includes(a) ? (
                              <CheckCircle2 className="mx-auto h-4 w-4 text-teal-600" />
                            ) : (
                              <span className="text-[var(--text-muted)]">—</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="card-surface rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold">JSON Backup & Restore</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              All records stay locally in your browser (`localStorage`). Backups are validated for schema and referential integrity before restoring.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" onClick={handleExportBackup}>
                <Download className="h-3.5 w-3.5" /> Export JSON Backup
              </Button>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-muted)]">
                <Upload className="h-3.5 w-3.5" /> Validate Backup File
                <input type="file" accept=".json" className="hidden" onChange={handleFileSelect} />
              </label>
            </div>
            {restoreErrors.length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 space-y-1">
                <strong>Restore rejected (existing data unchanged):</strong>
                {restoreErrors.map((err, i) => <div key={i}>• {err}</div>)}
              </div>
            )}
            {restorePreview && (
              <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs text-teal-900 space-y-2">
                <div><strong>Valid backup detected:</strong> {restorePreview.summary}</div>
                <Button size="sm" variant="teal" onClick={() => { restoreDatabase(restorePreview.raw); setRestorePreview(null); }}>
                  Confirm Restore
                </Button>
              </div>
            )}
          </div>

          <div className="card-surface rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-rose-700 dark:text-rose-400">Reset Demonstration Data</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Restores the default Tamil Nadu fictional seed dataset (10 participants, 10 activities, 9 support records, 20 attendance logs, 8 observations, 9 invoices).
            </p>
            <Button variant="danger" size="sm" onClick={() => setResetOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
            </Button>
            <p className="text-[11px] text-[var(--text-muted)]">Last saved: {formatDateTime(db.lastSavedAt)}</p>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="card-surface overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Module</th>
                  <th className="px-4 py-3 font-semibold">Ref</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {db.activityLog.map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--bg-surface)]">
                    <td className="px-4 py-2.5 whitespace-nowrap text-[var(--text-muted)]">{formatDateTime(log.timestamp)}</td>
                    <td className="px-4 py-2.5 font-medium">{log.actor}</td>
                    <td className="px-4 py-2.5 capitalize">{log.module}</td>
                    <td className="px-4 py-2.5 font-bold text-teal-700">{log.entityRef}</td>
                    <td className="px-4 py-2.5">{log.action}</td>
                    <td className="px-4 py-2.5 text-[var(--text-secondary)]">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={resetDemoData}
        title="Reset All Demo Data?"
        message="This will erase any records you added or edited in this browser and restore the initial fictional dataset."
        confirmLabel="Reset Everything"
        danger
      />
    </div>
  );
}
