import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  CalendarCheck,
  ShieldCheck,
  ClipboardCheck,
  MessageSquareHeart,
  ReceiptIndianRupee,
  Plus,
  ArrowRight,
  AlertTriangle,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useCareCircleStore } from '@/store/useCareCircleStore';
import { DemoBanner, PageHeader, StatusBadge, Button } from '@/components/ui/Common';
import { formatDate, formatINR, todayISO } from '@/lib/utils';

const CHART_COLORS = ['#2a9d8f', '#e06e38', '#1e2d4a', '#7ccfc4', '#f4ae82', '#6c7a93'];

export function DashboardPage() {
  const db = useCareCircleStore((s) => s.db);
  const navigate = useNavigate();
  const branchFilter = db.settings.activeBranchFilter;
  const today = todayISO();

  const data = useMemo(() => {
    const participants =
      branchFilter === 'all'
        ? db.participants
        : db.participants.filter((p) => p.branchId === branchFilter);
    const pIds = new Set(participants.map((p) => p.id));
    const programmes =
      branchFilter === 'all'
        ? db.programmes
        : db.programmes.filter((p) => p.branchId === branchFilter);
    const activeProgrammes = programmes.filter((p) => p.status !== 'Archived');
    const attendance = db.attendance.filter(
      (a) => a.status !== 'Reversed' && pIds.has(a.participantId)
    );
    const todayAttendance = attendance.filter((a) => a.date === today);
    const presentToday = todayAttendance.filter(
      (a) => a.attendance === 'Present' || a.attendance === 'Late'
    ).length;
    const supportRecords = db.supportRecords.filter((sr) => pIds.has(sr.participantId));
    const pendingReviews = supportRecords.filter(
      (sr) => sr.status === 'Pending Review' || (sr.reviewDate < today && sr.status !== 'Reviewed' && sr.status !== 'Archived')
    );
    const observations = db.observations.filter((o) => pIds.has(o.participantId));
    const familyDrafts = observations.filter(
      (o) => o.reviewStatus === 'Draft' || o.reviewStatus === 'Pending Review' || o.reviewStatus === 'Returned for Edit'
    );
    const invoices = db.invoices.filter(
      (i) => pIds.has(i.participantId) && i.status !== 'Voided' && i.status !== 'Reversed'
    );
    const totalBilled = invoices.reduce((s, i) => s + i.totalCharge, 0);
    const totalCollected = invoices.reduce((s, i) => s + i.paidAmount, 0);
    const totalOutstanding = invoices.reduce((s, i) => s + i.balance, 0);
    const overdueCount = invoices.filter((i) => i.status === 'Overdue').length;

    const assignedStaffToday = new Set(todayAttendance.map((a) => a.supportWorkerId)).size;
    const activeStaffCount = db.staff.filter(
      (st) => st.active && (branchFilter === 'all' || st.branchId === branchFilter)
    ).length;

    // Room / programme capacity bars for today's queue
    const sessionSummary = activeProgrammes.slice(0, 6).map((prg) => {
      const count = todayAttendance.filter(
        (a) => a.programmeId === prg.id && (a.attendance === 'Present' || a.attendance === 'Late' || a.attendance === 'Scheduled')
      ).length;
      return {
        id: prg.id,
        name: prg.name,
        location: prg.location,
        time: `${prg.startTime}–${prg.endTime}`,
        count,
        capacity: prg.groupCapacity,
        pct: Math.min(100, Math.round((count / Math.max(1, prg.groupCapacity)) * 100)),
      };
    });

    // Attendance trend by date (last 6 dates present)
    const datesMap = new Map<string, { date: string; Present: number; Late: number; Absent: number }>();
    for (const a of attendance) {
      const existing = datesMap.get(a.date) ?? { date: a.date, Present: 0, Late: 0, Absent: 0 };
      if (a.attendance === 'Present') existing.Present += 1;
      else if (a.attendance === 'Late') existing.Late += 1;
      else if (a.attendance === 'Absent' || a.attendance === 'Excused') existing.Absent += 1;
      datesMap.set(a.date, existing);
    }
    const trend = Array.from(datesMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-7)
      .map((d) => ({ ...d, label: formatDate(d.date, 'dd MMM') }));

    // Participation by programme category
    const catMap = new Map<string, number>();
    for (const a of attendance) {
      const prg = db.programmes.find((p) => p.id === a.programmeId);
      if (!prg) continue;
      catMap.set(prg.category, (catMap.get(prg.category) ?? 0) + 1);
    }
    const byCategory = Array.from(catMap.entries()).map(([name, value]) => ({ name, value }));

    // Fee status distribution
    const feeMap = new Map<string, number>();
    for (const inv of invoices) {
      feeMap.set(inv.status, (feeMap.get(inv.status) ?? 0) + 1);
    }
    const feeBreakdown = Array.from(feeMap.entries()).map(([name, value]) => ({ name, value }));

    // Exceptions
    const consentDue = participants.filter(
      (p) => p.consentRecord === 'Renewal Due' || p.consentRecord === 'Pending Review'
    );

    return {
      participants,
      activeProgrammes,
      todayAttendance,
      presentToday,
      pendingReviews,
      familyDrafts,
      totalBilled,
      totalCollected,
      totalOutstanding,
      overdueCount,
      assignedStaffToday,
      activeStaffCount,
      sessionSummary,
      trend,
      byCategory,
      feeBreakdown,
      consentDue,
    };
  }, [db, branchFilter, today]);

  const kpis = [
    {
      label: "Today's Attendance",
      value: `${data.presentToday} / ${data.todayAttendance.length || 0}`,
      sub: 'Checked in or late today',
      icon: CalendarCheck,
      tone: 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300',
      to: '/attendance',
    },
    {
      label: 'Programme Participation',
      value: `${data.activeProgrammes.length}`,
      sub: `${data.participants.filter((p) => p.status === 'Active').length} active participants`,
      icon: Users,
      tone: 'bg-peach-50 text-peach-700 dark:bg-peach-900/30 dark:text-peach-300',
      to: '/programmes',
    },
    {
      label: 'Staff Coverage',
      value: `${data.assignedStaffToday} / ${data.activeStaffCount}`,
      sub: 'Assigned to today’s shifts',
      icon: ShieldCheck,
      tone: 'bg-navy-50 text-navy-700 dark:bg-navy-800 dark:text-navy-200',
      to: '/attendance?tab=roster',
    },
    {
      label: 'Pending Reviews',
      value: `${data.pendingReviews.length}`,
      sub: 'Support records awaiting check',
      icon: ClipboardCheck,
      tone: 'bg-peach-100 text-peach-800 dark:bg-peach-900/40 dark:text-peach-200',
      to: '/support-records?status=Pending+Review',
    },
    {
      label: 'Family Draft Updates',
      value: `${data.familyDrafts.length}`,
      sub: 'Draft, pending or returned',
      icon: MessageSquareHeart,
      tone: 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300',
      to: '/observations',
    },
    {
      label: 'Fee Status (Balance)',
      value: formatINR(data.totalOutstanding),
      sub: `${formatINR(data.totalCollected)} collected · ${data.overdueCount} overdue`,
      icon: ReceiptIndianRupee,
      tone: data.overdueCount > 0 ? 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300' : 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300',
      to: '/fees',
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="CareCircle Operations Board"
        description={`Daily schedule, attendance queue, and support documentation overview · ${formatDate(today, 'EEEE, dd MMM yyyy')}`}
        badge="DEMO SESSION"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => navigate('/participants?action=new')}>
              <Plus className="h-3.5 w-3.5" /> Register Participant
            </Button>
            <Button variant="teal" size="sm" onClick={() => navigate('/attendance?action=new')}>
              <Clock className="h-3.5 w-3.5" /> Log Attendance
            </Button>
            <Button variant="primary" size="sm" onClick={() => navigate('/observations?action=new')}>
              <MessageSquareHeart className="h-3.5 w-3.5" /> Draft Family Update
            </Button>
          </>
        }
      />

      <DemoBanner compact />

      {/* 6 KPI cards with drill-down */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => navigate(kpi.to)}
              className="card-surface group flex flex-col justify-between rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:border-teal-400"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  {kpi.label}
                </span>
                <span className={`rounded-xl p-1.5 ${kpi.tone}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3">
                <div className="text-xl font-extrabold tracking-tight text-navy-900 dark:text-peach-50">
                  {kpi.value}
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                  <span className="truncate">{kpi.sub}</span>
                  <ArrowRight className="h-3 w-3 shrink-0 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Primary Workspace Split: Today's Working Queue + Exceptions/Tasks */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* Today's Session Capacity & Check-In Queue */}
        <section className="card-surface rounded-2xl p-5 xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-navy-900 dark:text-peach-50">
                Today’s Active Session Queue & Capacity
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Live attendance counts against configured room capacities.
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/attendance')}>
              Open Full Log <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {data.sessionSummary.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => navigate(`/programmes?selected=${s.id}`)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-left transition hover:border-teal-400"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-navy-900 dark:text-peach-50">
                      {s.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {s.location} · {s.time}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-navy-900 px-2 py-0.5 text-[10px] font-bold text-white dark:bg-peach-500">
                    {s.count}/{s.capacity}
                  </span>
                </div>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-peach-100 dark:bg-navy-800">
                  <div
                    className={`h-full rounded-full transition-all ${s.pct >= 90 ? 'bg-peach-500' : 'bg-teal-500'}`}
                    style={{ width: `${s.pct}%` }}
                  />
                </div>
              </button>
            ))}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                  <th className="py-2 pr-3 font-semibold">Participant</th>
                  <th className="py-2 pr-3 font-semibold">Session</th>
                  <th className="py-2 pr-3 font-semibold">Check-in</th>
                  <th className="py-2 pr-3 font-semibold">Staff</th>
                  <th className="py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {data.todayAttendance.slice(0, 6).map((a) => {
                  const p = db.participants.find((x) => x.id === a.participantId);
                  const prg = db.programmes.find((x) => x.id === a.programmeId);
                  const st = db.staff.find((x) => x.id === a.supportWorkerId);
                  return (
                    <tr key={a.id} className="hover:bg-[var(--bg-surface)]">
                      <td className="py-2.5 pr-3 font-semibold text-navy-900 dark:text-peach-50">
                        {p?.alias ?? '—'}
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--text-secondary)]">
                        {prg?.name ?? '—'}
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--text-secondary)]">
                        {a.checkInTime || 'Scheduled'}
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--text-secondary)]">
                        {st?.name ?? '—'}
                      </td>
                      <td className="py-2.5">
                        <StatusBadge status={a.attendance} />
                      </td>
                    </tr>
                  );
                })}
                {data.todayAttendance.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[var(--text-muted)]">
                      No attendance records logged for today yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Action Queue & Notices */}
        <section className="card-surface flex flex-col rounded-2xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-navy-900 dark:text-peach-50">
              Pending Reviews & Exceptions
            </h2>
            <AlertTriangle className="h-4 w-4 text-peach-500" />
          </div>

          <div className="space-y-2.5 flex-1">
            {data.pendingReviews.slice(0, 2).map((sr) => {
              const p = db.participants.find((x) => x.id === sr.participantId);
              return (
                <button
                  key={sr.id}
                  type="button"
                  onClick={() => navigate(`/support-records?selected=${sr.id}`)}
                  className="w-full rounded-xl border border-peach-200 bg-peach-50/70 p-3 text-left transition hover:border-peach-400 dark:border-peach-900/50 dark:bg-peach-950/20"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-peach-800 dark:text-peach-200">
                      {sr.refCode} · Support Review
                    </span>
                    <StatusBadge status={sr.status} />
                  </div>
                  <p className="mt-1 text-xs font-semibold text-navy-900 dark:text-peach-50">
                    {p?.alias}: {sr.goalLabel}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Review date: {formatDate(sr.reviewDate)}
                  </p>
                </button>
              );
            })}

            {data.familyDrafts.slice(0, 2).map((obs) => {
              const p = db.participants.find((x) => x.id === obs.participantId);
              return (
                <button
                  key={obs.id}
                  type="button"
                  onClick={() => navigate(`/observations?selected=${obs.id}`)}
                  className="w-full rounded-xl border border-teal-200 bg-teal-50/60 p-3 text-left transition hover:border-teal-400 dark:border-teal-900/50 dark:bg-teal-950/20"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-teal-800 dark:text-teal-200">
                      {obs.refCode} · Family Update
                    </span>
                    <StatusBadge status={obs.reviewStatus} />
                  </div>
                  <p className="mt-1 truncate text-xs font-semibold text-navy-900 dark:text-peach-50">
                    {p?.alias} — {obs.observationNote}
                  </p>
                </button>
              );
            })}

            {data.consentDue.slice(0, 2).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => navigate(`/participants?selected=${p.id}`)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-left transition hover:border-navy-400"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-navy-800 dark:text-navy-200">
                    {p.refCode} · Consent Notice
                  </span>
                  <StatusBadge status={p.consentRecord} />
                </div>
                <p className="mt-1 text-xs font-semibold text-navy-900 dark:text-peach-50">
                  {p.alias} ({p.guardianAlias})
                </p>
              </button>
            ))}

            {data.pendingReviews.length === 0 &&
              data.familyDrafts.length === 0 &&
              data.consentDue.length === 0 && (
                <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-[var(--text-muted)]">
                  <CheckCircle2 className="mb-2 h-7 w-7 text-teal-500" />
                  No pending reviews or exceptions.
                </div>
              )}
          </div>
        </section>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="card-surface rounded-2xl p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-navy-900 dark:text-peach-50">
                Attendance Trend (Recent Sessions)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Grouped by recorded attendance status from persisted logs.
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/reports')}>
              Reports
            </Button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(108,122,147,0.18)" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="Present" fill="#2a9d8f" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Late" fill="#e06e38" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Absent" fill="#1e2d4a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card-surface rounded-2xl p-5">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-navy-900 dark:text-peach-50">
              Participation by Category
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Click Reports for detailed breakdowns.
            </p>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.byCategory}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={78}
                  paddingAngle={2}
                >
                  {data.byCategory.map((entry, idx) => (
                    <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
            {data.byCategory.slice(0, 6).map((c, idx) => (
              <span key={c.name} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                />
                {c.name} ({c.value})
              </span>
            ))}
          </div>
        </section>
      </div>

      {/* Recent Activity */}
      <section className="card-surface rounded-2xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-navy-900 dark:text-peach-50">
            Recent Centre Activity
          </h2>
          <Button variant="ghost" size="sm" onClick={() => navigate('/settings?tab=audit')}>
            Full Audit Log <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
          {db.activityLog.slice(0, 6).map((log) => (
            <div
              key={log.id}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-teal-700 dark:text-teal-300">{log.entityRef}</span>
                <span className="text-[var(--text-muted)]">{formatDate(log.timestamp.slice(0, 10), 'dd MMM')}</span>
              </div>
              <p className="mt-1 text-xs font-medium text-navy-900 dark:text-peach-50">
                {log.summary}
              </p>
              <p className="mt-1 text-[10px] text-[var(--text-muted)]">{log.actor}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
