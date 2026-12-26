import React, { useMemo, useState, useRef, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  ClipboardList,
  Clock,
  MessageSquareHeart,
  ReceiptIndianRupee,
  BarChart3,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  ShieldCheck,
  Building2,
  AlertTriangle,
  ChevronDown,
} from 'lucide-react';
import { useCareCircleStore } from '@/store/useCareCircleStore';
import { ROLE_DEFINITIONS, ROLE_LIST, hasPermission, type ModuleKey } from '@/lib/permissions';
import { BrandLogo, ToastContainer } from '@/components/ui/Common';
import { cn, formatINR, todayISO } from '@/lib/utils';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  module: ModuleKey;
  group: 'Core' | 'Operations' | 'Insights';
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard, module: 'dashboard', group: 'Core' },
  { label: 'Participants & Contacts', to: '/participants', icon: Users, module: 'participants', group: 'Core' },
  { label: 'Programmes & Activities', to: '/programmes', icon: CalendarDays, module: 'programmes', group: 'Core' },
  { label: 'Support Records', to: '/support-records', icon: ClipboardList, module: 'support', group: 'Operations' },
  { label: 'Attendance & Roster', to: '/attendance', icon: Clock, module: 'attendance', group: 'Operations' },
  { label: 'Observations & Updates', to: '/observations', icon: MessageSquareHeart, module: 'observations', group: 'Operations' },
  { label: 'Fees & Payments', to: '/fees', icon: ReceiptIndianRupee, module: 'fees', group: 'Insights' },
  { label: 'Reports & Analytics', to: '/reports', icon: BarChart3, module: 'reports', group: 'Insights' },
  { label: 'Settings & Data', to: '/settings', icon: Settings, module: 'settings', group: 'Insights' },
];

export function AppShell() {
  const db = useCareCircleStore((s) => s.db);
  const setActiveRole = useCareCircleStore((s) => s.setActiveRole);
  const setActiveBranchFilter = useCareCircleStore((s) => s.setActiveBranchFilter);
  const toggleTheme = useCareCircleStore((s) => s.toggleTheme);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const roleRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const roleDef = ROLE_DEFINITIONS[db.settings.activeRole];
  const today = todayISO();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (roleRef.current && !roleRef.current.contains(e.target as Node)) setRoleMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // Global search across real stored records
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: { id: string; type: string; ref: string; title: string; subtitle: string; to: string }[] = [];

    for (const p of db.participants) {
      if (`${p.refCode} ${p.alias} ${p.guardianAlias} ${p.ageBand}`.toLowerCase().includes(q)) {
        hits.push({ id: p.id, type: 'Participant', ref: p.refCode, title: p.alias, subtitle: `${p.ageBand} · ${p.guardianAlias}`, to: `/participants?selected=${p.id}` });
      }
    }
    for (const prg of db.programmes) {
      if (`${prg.refCode} ${prg.name} ${prg.category} ${prg.location}`.toLowerCase().includes(q)) {
        hits.push({ id: prg.id, type: 'Programme', ref: prg.refCode, title: prg.name, subtitle: `${prg.category} · ${prg.location}`, to: `/programmes?selected=${prg.id}` });
      }
    }
    for (const sr of db.supportRecords) {
      const pName = db.participants.find((p) => p.id === sr.participantId)?.alias ?? '';
      if (`${sr.refCode} ${sr.goalLabel} ${pName} ${sr.preference}`.toLowerCase().includes(q)) {
        hits.push({ id: sr.id, type: 'Support Record', ref: sr.refCode, title: sr.goalLabel, subtitle: `${pName} · ${sr.status}`, to: `/support-records?selected=${sr.id}` });
      }
    }
    for (const obs of db.observations) {
      const pName = db.participants.find((p) => p.id === obs.participantId)?.alias ?? '';
      if (`${obs.refCode} ${pName} ${obs.observationNote}`.toLowerCase().includes(q)) {
        hits.push({ id: obs.id, type: 'Observation', ref: obs.refCode, title: `Update: ${pName}`, subtitle: obs.reviewStatus, to: `/observations?selected=${obs.id}` });
      }
    }
    for (const inv of db.invoices) {
      const pName = db.participants.find((p) => p.id === inv.participantId)?.alias ?? '';
      if (`${inv.refCode} ${pName} ${inv.feeCycleLabel} ${inv.status}`.toLowerCase().includes(q)) {
        hits.push({ id: inv.id, type: 'Fee Invoice', ref: inv.refCode, title: `${inv.refCode} · ${pName}`, subtitle: `${formatINR(inv.balance)} balance · ${inv.status}`, to: `/fees?selected=${inv.id}` });
      }
    }
    return hits.slice(0, 10);
  }, [searchQuery, db]);

  // Derived work-queue alerts
  const alerts = useMemo(() => {
    const list: { id: string; title: string; detail: string; to: string; severity: 'warn' | 'info' }[] = [];
    const pendingObs = db.observations.filter((o) => o.reviewStatus === 'Pending Review' || o.reviewStatus === 'Returned for Edit');
    if (pendingObs.length > 0) {
      list.push({ id: 'obs', title: `${pendingObs.length} family update(s) awaiting review`, detail: 'Open Observations review queue', to: '/observations', severity: 'info' });
    }
    const pendingSupport = db.supportRecords.filter((s) => s.status === 'Pending Review' || (s.reviewDate < today && s.status !== 'Reviewed' && s.status !== 'Archived'));
    if (pendingSupport.length > 0) {
      list.push({ id: 'sr', title: `${pendingSupport.length} support record(s) due for review`, detail: 'Check due dates and staff notes', to: '/support-records', severity: 'warn' });
    }
    const overdueInv = db.invoices.filter((i) => i.status === 'Overdue');
    if (overdueInv.length > 0) {
      const sum = overdueInv.reduce((acc, i) => acc + i.balance, 0);
      list.push({ id: 'inv', title: `${overdueInv.length} overdue invoice(s) (${formatINR(sum)})`, detail: 'Review fee ledger & reminders', to: '/fees', severity: 'warn' });
    }
    const consentDue = db.participants.filter((p) => p.consentRecord === 'Renewal Due' || p.consentRecord === 'Pending Review');
    if (consentDue.length > 0) {
      list.push({ id: 'con', title: `${consentDue.length} participant consent item(s)`, detail: 'Renewal due or pending onboarding review', to: '/participants', severity: 'info' });
    }
    return list;
  }, [db, today]);

  const groups: NavItem['group'][] = ['Core', 'Operations', 'Insights'];

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-navy-900 text-navy-100">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <BrandLogo collapsed={!isMobile && collapsed} />
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
            className="rounded-lg p-1.5 text-navy-200 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden rounded-lg p-1.5 text-navy-300 hover:bg-white/10 hover:text-white lg:inline-flex"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
        {groups.map((grp) => {
          const items = NAV_ITEMS.filter(
            (i) => i.group === grp && hasPermission(db.settings.activeRole, i.module, 'view')
          );
          if (items.length === 0) return null;
          return (
            <div key={grp}>
              {(!collapsed || isMobile) && (
                <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-navy-300/80">
                  {grp}
                </p>
              )}
              <div className="space-y-1">
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      title={!isMobile && collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium transition',
                          isActive
                            ? 'bg-teal-600 text-white shadow-sm'
                            : 'text-navy-200 hover:bg-white/10 hover:text-white'
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-4 py-3">
        {!collapsed || isMobile ? (
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-peach-200">
              <ShieldCheck className="h-3.5 w-3.5 text-teal-400" />
              <span>Demo Session Only</span>
            </div>
            <p className="text-[10px] text-navy-300/80">
              Powered by{' '}
              <a
                href="https://www.legendaryone.in"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-white"
              >
                Legendary One
              </a>
            </p>
          </div>
        ) : (
          <div className="flex justify-center" title="Powered by Legendary One">
            <ShieldCheck className="h-4 w-4 text-teal-400" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-surface)] text-[var(--text-primary)]">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 transition-all duration-200 lg:block no-print',
          collapsed ? 'w-[74px]' : 'w-64'
        )}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div className="fixed inset-0 bg-navy-950/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 max-w-[82vw]">{renderSidebarContent(true)}</aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-card)]/95 px-4 backdrop-blur-md sm:px-6 no-print">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Global search */}
            <div ref={searchRef} className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search participants, activities, records, invoices…"
                aria-label="Global search"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-xs sm:text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
              {searchOpen && searchQuery.trim() && (
                <div className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-80 overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2 shadow-xl">
                  {searchResults.length === 0 ? (
                    <p className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                      No matching records for "{searchQuery}".
                    </p>
                  ) : (
                    searchResults.map((hit) => (
                      <button
                        key={`${hit.type}-${hit.id}`}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchQuery('');
                          navigate(hit.to);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-[var(--bg-muted)]"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-navy-900 dark:text-peach-50">
                            {hit.title}
                          </div>
                          <div className="truncate text-[11px] text-[var(--text-muted)]">
                            {hit.subtitle}
                          </div>
                        </div>
                        <span className="shrink-0 rounded-md bg-peach-100 px-2 py-0.5 text-[10px] font-semibold text-peach-800 dark:bg-navy-800 dark:text-peach-200">
                          {hit.type} · {hit.ref}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Branch filter */}
            <div className="hidden items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 md:flex">
              <Building2 className="h-3.5 w-3.5 text-teal-600" />
              <select
                value={db.settings.activeBranchFilter}
                onChange={(e) => setActiveBranchFilter(e.target.value)}
                aria-label="Filter by branch"
                className="bg-transparent text-xs font-medium text-[var(--text-primary)] focus:outline-none"
              >
                <option value="all">All Branches</option>
                {db.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark mode"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            >
              {db.settings.theme === 'dark' ? <Sun className="h-4 w-4 text-peach-300" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Open notifications"
                className="relative rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
              >
                <Bell className="h-4 w-4" />
                {alerts.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-peach-500 text-[9px] font-bold text-white">
                    {alerts.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-80 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 shadow-xl">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-navy-900 dark:text-peach-50">
                      Operational Alerts
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)]">Derived live</span>
                  </div>
                  {alerts.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                      All queues are clear right now.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {alerts.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            navigate(a.to);
                          }}
                          className="flex w-full items-start gap-2.5 rounded-xl bg-[var(--bg-surface)] p-2.5 text-left hover:bg-[var(--bg-muted)]"
                        >
                          <AlertTriangle
                            className={cn(
                              'mt-0.5 h-4 w-4 shrink-0',
                              a.severity === 'warn' ? 'text-peach-600' : 'text-teal-600'
                            )}
                          />
                          <div>
                            <p className="text-xs font-semibold text-navy-900 dark:text-peach-50">
                              {a.title}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">{a.detail}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Role switcher */}
            <div ref={roleRef} className="relative">
              <button
                type="button"
                onClick={() => setRoleMenuOpen((o) => !o)}
                className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-left hover:bg-[var(--bg-muted)]"
                aria-label="Switch demo role"
              >
                <span className={cn('hidden rounded-lg px-2 py-0.5 text-[10px] font-bold sm:inline-flex', roleDef.accentColor)}>
                  {roleDef.shortLabel}
                </span>
                <div className="hidden text-right leading-tight md:block">
                  <div className="text-xs font-semibold text-navy-900 dark:text-peach-50">
                    {roleDef.demoUserName}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">Demo Role Switcher</div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              </button>
              {roleMenuOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2 shadow-xl">
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Switch Demo Role (Frontend Only)
                  </p>
                  {ROLE_LIST.map((r) => (
                    <button
                      key={r.key}
                      type="button"
                      onClick={() => {
                        setActiveRole(r.key);
                        setRoleMenuOpen(false);
                      }}
                      className={cn(
                        'mt-1 w-full rounded-xl px-2.5 py-2 text-left transition',
                        r.key === db.settings.activeRole
                          ? 'bg-teal-50 ring-1 ring-teal-300 dark:bg-teal-900/30 dark:ring-teal-700'
                          : 'hover:bg-[var(--bg-muted)]'
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-navy-900 dark:text-peach-50">
                          {r.label}
                        </span>
                        <span className="text-[10px] text-[var(--text-muted)]">{r.demoUserName}</span>
                      </div>
                      <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">{r.description}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page outlet */}
        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8 print-container">
          <Outlet />
        </main>

        {/* Subtle footer */}
        <footer className="border-t border-[var(--border-subtle)] px-6 py-3 text-center text-[11px] text-[var(--text-muted)] no-print">
          <span>
            {db.settings.centreName} · {db.settings.tagline} · Powered by{' '}
            <a
              href="https://www.legendaryone.in"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-teal-700 hover:underline dark:text-teal-300"
            >
              Legendary One
            </a>{' '}
            · Browser-only demonstration (no external server or real data)
          </span>
        </footer>
      </div>

      <ToastContainer />
    </div>
  );
}
