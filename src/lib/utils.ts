import { format, parseISO, isValid } from 'date-fns';

export function cn(...classes: (string | boolean | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? roundCurrency(amount) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatDate(iso?: string, fmt = 'dd MMM yyyy'): string {
  if (!iso) return '—';
  const d = iso.length <= 10 ? parseISO(`${iso}T00:00:00`) : parseISO(iso);
  if (!isValid(d)) return iso;
  return format(d, fmt);
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = parseISO(iso);
  if (!isValid(d)) return iso;
  return format(d, 'dd MMM yyyy, HH:mm');
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function nextRefCode(prefix: string, existingCodes: string[]): string {
  const pattern = new RegExp(`^${prefix}-(\\d+)$`);
  let max = 0;
  for (const code of existingCodes) {
    const m = pattern.exec(code);
    if (m) {
      const n = Number.parseInt(m[1], 10);
      if (n > max) max = n;
    }
  }
  return `${prefix}-${String(max + 1).padStart(3, '0')}`;
}

export function statusBadgeClasses(status: string): string {
  const s = status.toLowerCase();
  if (
    s.includes('active') ||
    s.includes('present') ||
    s.includes('paid') && !s.includes('partial') ||
    s.includes('approved') ||
    s.includes('acknowledged') ||
    s.includes('signed') ||
    s.includes('completed') ||
    s.includes('reviewed')
  ) {
    return 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-900/40 dark:text-teal-200 dark:border-teal-700/50';
  }
  if (
    s.includes('pending') ||
    s.includes('onboarding') ||
    s.includes('partial') ||
    s.includes('renewal') ||
    s.includes('late') ||
    s.includes('scheduled') ||
    s.includes('open')
  ) {
    return 'bg-peach-100 text-peach-800 border-peach-200 dark:bg-peach-900/40 dark:text-peach-200 dark:border-peach-700/50';
  }
  if (
    s.includes('overdue') ||
    s.includes('exception') ||
    s.includes('withdrawn') ||
    s.includes('returned') ||
    s.includes('absent') ||
    s.includes('full') ||
    s.includes('void') ||
    s.includes('reversed')
  ) {
    return 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-900/40 dark:text-rose-200 dark:border-rose-700/50';
  }
  if (s.includes('hold') || s.includes('draft') || s.includes('excused')) {
    return 'bg-navy-100 text-navy-700 border-navy-200 dark:bg-navy-800/70 dark:text-navy-200 dark:border-navy-600/50';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
