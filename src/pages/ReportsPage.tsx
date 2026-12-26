import { useMemo, useState } from 'react';
import { Download, Printer, BarChart3 } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useCareCircleStore } from '@/store/useCareCircleStore';
import { exportToCSV, exportToExcel } from '@/lib/exportUtils';
import { Button, DemoBanner, PageHeader, StatusBadge } from '@/components/ui/Common';
import { formatDate, formatINR } from '@/lib/utils';

type ReportTab = 'attendance' | 'utilisation' | 'fees' | 'updates';

export function ReportsPage() {
  const db = useCareCircleStore((s) => s.db);
  const [tab, setTab] = useState<ReportTab>('attendance');
  const branchFilter = db.settings.activeBranchFilter;

  const stats = useMemo(() => {
    const participants =
      branchFilter === 'all'
        ? db.participants
        : db.participants.filter((p) => p.branchId === branchFilter);
    const pIds = new Set(participants.map((p) => p.id));
    const programmes =
      branchFilter === 'all'
        ? db.programmes
        : db.programmes.filter((p) => p.branchId === branchFilter);
    const attendance = db.attendance.filter((a) => a.status !== 'Reversed' && pIds.has(a.participantId));
    const invoices = db.invoices.filter((i) => pIds.has(i.participantId) && i.status !== 'Voided' && i.status !== 'Reversed');
    const observations = db.observations.filter((o) => pIds.has(o.participantId));

    const totalSessions = attendance.length;
    const presentOrLate = attendance.filter((a) => a.attendance === 'Present' || a.attendance === 'Late').length;
    const attendanceRate = totalSessions > 0 ? Math.round((presentOrLate / totalSessions) * 100) : 0;

    // Programme utilisation
    const utilisation = programmes.map((prg) => {
      const logged = attendance.filter((a) => a.programmeId === prg.id).length;
      const linked = db.supportRecords.filter((sr) => sr.agreedActivityId === prg.id && sr.status !== 'Archived').length;
      const pct = Math.min(100, Math.round((linked / Math.max(1, prg.groupCapacity)) * 100));
      return {
        refCode: prg.refCode,
        name: prg.name,
        category: prg.category,
        capacity: prg.groupCapacity,
        linked,
        logged,
        pct,
        status: prg.status,
      };
    });

    // Attendance by status
    const attByStatus = ['Present', 'Late', 'Scheduled', 'Excused', 'Absent'].map((st) => ({
      name: st,
      count: attendance.filter((a) => a.attendance === st).length,
    }));

    // Fee summary by plan
    const feeByPlan = db.feePlans.map((fp) => {
      const matched = invoices.filter((i) => i.feePlanId === fp.id);
      return {
        plan: fp.name,
        count: matched.length,
        billed: matched.reduce((s, i) => s + i.totalCharge, 0),
        collected: matched.reduce((s, i) => s + i.paidAmount, 0),
        balance: matched.reduce((s, i) => s + i.balance, 0),
      };
    });

    // Observations turnaround
    const obsByStatus = ['Draft', 'Pending Review', 'Returned for Edit', 'Approved (Demo)', 'Acknowledged (Demo)'].map((st) => ({
      name: st,
      count: observations.filter((o) => o.reviewStatus === st).length,
    }));

    return {
      participants,
      attendance,
      invoices,
      observations,
      attendanceRate,
      utilisation,
      attByStatus,
      feeByPlan,
      obsByStatus,
      totalBilled: invoices.reduce((s, i) => s + i.totalCharge, 0),
      totalCollected: invoices.reduce((s, i) => s + i.paidAmount, 0),
      totalBalance: invoices.reduce((s, i) => s + i.balance, 0),
    };
  }, [db, branchFilter]);

  const exportCurrent = (type: 'csv' | 'xlsx') => {
    if (tab === 'attendance') {
      const headers = ['Status', 'Count'];
      const rows = stats.attByStatus.map((r) => [r.name, r.count]);
      if (type === 'csv') exportToCSV('carecircle-attendance-summary.csv', headers, rows);
      else exportToExcel('carecircle-attendance-summary.xlsx', 'Attendance', headers, rows);
    } else if (tab === 'utilisation') {
      const headers = ['Ref ID', 'Programme', 'Category', 'Capacity', 'Linked Plans', 'Sessions Logged', 'Utilisation %', 'Status'];
      const rows = stats.utilisation.map((u) => [u.refCode, u.name, u.category, u.capacity, u.linked, u.logged, u.pct, u.status]);
      if (type === 'csv') exportToCSV('carecircle-utilisation-report.csv', headers, rows);
      else exportToExcel('carecircle-utilisation-report.xlsx', 'Utilisation', headers, rows);
    } else if (tab === 'fees') {
      const headers = ['Plan', 'Invoices', 'Billed (INR)', 'Collected (INR)', 'Balance (INR)'];
      const rows = stats.feeByPlan.map((f) => [f.plan, f.count, f.billed, f.collected, f.balance]);
      if (type === 'csv') exportToCSV('carecircle-fee-summary.csv', headers, rows);
      else exportToExcel('carecircle-fee-summary.xlsx', 'FeeSummary', headers, rows);
    } else {
      const headers = ['Review Status', 'Count'];
      const rows = stats.obsByStatus.map((o) => [o.name, o.count]);
      if (type === 'csv') exportToCSV('carecircle-updates-report.csv', headers, rows);
      else exportToExcel('carecircle-updates-report.xlsx', 'FamilyUpdates', headers, rows);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports & Centre Analytics"
        description={`Aggregate fictional reporting derived directly from persisted records · ${db.settings.centreName}`}
        badge="DEMO REPORTS"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => exportCurrent('csv')}><Download className="h-3.5 w-3.5" /> CSV</Button>
            <Button variant="outline" size="sm" onClick={() => exportCurrent('xlsx')}><Download className="h-3.5 w-3.5" /> Excel</Button>
            <Button variant="primary" size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" /> Print / PDF</Button>
          </>
        }
      />

      <DemoBanner compact />

      {/* Printable Header */}
      <div className="hidden print:block border-b pb-3 mb-4">
        <h2 className="text-lg font-bold">{db.settings.centreName} — Operations Report (DEMO)</h2>
        <p className="text-xs">{db.settings.address} · Generated {formatDate(new Date().toISOString().slice(0, 10))} · Powered by Legendary One</p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 no-print">
        {[
          { id: 'attendance', label: 'Attendance Summary' },
          { id: 'utilisation', label: 'Programme Utilisation' },
          { id: 'fees', label: 'Fee Billing & Balances' },
          { id: 'updates', label: 'Family Updates Status' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as ReportTab)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === t.id
                ? 'bg-navy-800 text-white dark:bg-peach-500'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="card-surface rounded-2xl p-4">
          <span className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Attendance Rate</span>
          <div className="mt-1 text-2xl font-extrabold text-teal-700 dark:text-teal-300">{stats.attendanceRate}%</div>
        </div>
        <div className="card-surface rounded-2xl p-4">
          <span className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Total Billed (INR)</span>
          <div className="mt-1 text-2xl font-extrabold text-navy-900 dark:text-peach-50">{formatINR(stats.totalBilled)}</div>
        </div>
        <div className="card-surface rounded-2xl p-4">
          <span className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Collected (Demo)</span>
          <div className="mt-1 text-2xl font-extrabold text-teal-700 dark:text-teal-300">{formatINR(stats.totalCollected)}</div>
        </div>
        <div className="card-surface rounded-2xl p-4">
          <span className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Outstanding Balance</span>
          <div className="mt-1 text-2xl font-extrabold text-peach-600 dark:text-peach-300">{formatINR(stats.totalBalance)}</div>
        </div>
      </div>

      {/* Report Content */}
      {tab === 'attendance' && (
        <div className="card-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold"><BarChart3 className="h-4 w-4 text-teal-600" /> Attendance Status Distribution</div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.attByStatus}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(108,122,147,0.18)" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2a9d8f" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {tab === 'utilisation' && (
        <div className="card-surface overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="px-4 py-3 font-semibold">Ref ID</th>
                  <th className="px-4 py-3 font-semibold">Programme</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold text-right">Capacity</th>
                  <th className="px-4 py-3 font-semibold text-right">Linked Plans</th>
                  <th className="px-4 py-3 font-semibold text-right">Logged Sessions</th>
                  <th className="px-4 py-3 font-semibold">Utilisation</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {stats.utilisation.map((u) => (
                  <tr key={u.refCode}>
                    <td className="px-4 py-3 font-bold text-teal-700">{u.refCode}</td>
                    <td className="px-4 py-3 font-semibold">{u.name}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{u.category}</td>
                    <td className="px-4 py-3 text-right">{u.capacity}</td>
                    <td className="px-4 py-3 text-right">{u.linked}</td>
                    <td className="px-4 py-3 text-right">{u.logged}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-20 overflow-hidden rounded-full bg-peach-100 dark:bg-navy-800">
                          <div className="h-full bg-teal-500" style={{ width: `${u.pct}%` }} />
                        </div>
                        <span className="font-semibold">{u.pct}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={u.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'fees' && (
        <div className="card-surface overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="px-4 py-3 font-semibold">Fee Plan</th>
                  <th className="px-4 py-3 font-semibold text-right">Invoices</th>
                  <th className="px-4 py-3 font-semibold text-right">Billed (INR)</th>
                  <th className="px-4 py-3 font-semibold text-right">Collected (INR)</th>
                  <th className="px-4 py-3 font-semibold text-right">Balance (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {stats.feeByPlan.map((f) => (
                  <tr key={f.plan}>
                    <td className="px-4 py-3 font-semibold">{f.plan}</td>
                    <td className="px-4 py-3 text-right">{f.count}</td>
                    <td className="px-4 py-3 text-right">{formatINR(f.billed)}</td>
                    <td className="px-4 py-3 text-right text-teal-700 font-semibold">{formatINR(f.collected)}</td>
                    <td className="px-4 py-3 text-right text-peach-600 font-bold">{formatINR(f.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'updates' && (
        <div className="card-surface rounded-2xl p-5">
          <h3 className="mb-4 text-sm font-bold">Family Draft Updates by Review Status</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.obsByStatus}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(108,122,147,0.18)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#e06e38" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <p className="text-[11px] text-[var(--text-muted)] text-center">
        {db.settings.printFooterNote} · Powered by Legendary One
      </p>
    </div>
  );
}
