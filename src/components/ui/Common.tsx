import React, { useEffect } from 'react';
import { X, AlertTriangle, CheckCircle2, Info, AlertCircle } from 'lucide-react';
import { cn, statusBadgeClasses } from '@/lib/utils';
import { useCareCircleStore } from '@/store/useCareCircleStore';

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        statusBadgeClasses(status),
        className
      )}
    >
      {status}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  badge,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  badge?: string;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight text-navy-900 dark:text-peach-50 sm:text-2xl">
            {title}
          </h1>
          {badge && (
            <span className="rounded-full bg-peach-100 px-2.5 py-0.5 text-[11px] font-semibold text-peach-800 dark:bg-peach-900/40 dark:text-peach-200">
              {badge}
            </span>
          )}
        </div>
        {description && (
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 no-print">{actions}</div>}
    </div>
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost' | 'teal';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary: 'bg-navy-800 text-white hover:bg-navy-700 dark:bg-peach-500 dark:text-white dark:hover:bg-peach-400 shadow-sm',
    teal: 'bg-teal-600 text-white hover:bg-teal-700 shadow-sm',
    secondary: 'bg-peach-100 text-peach-900 hover:bg-peach-200 dark:bg-navy-700 dark:text-peach-100 dark:hover:bg-navy-600',
    outline: 'border border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm',
    ghost: 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs gap-1.5 rounded-lg',
    md: 'px-3.5 py-2 text-sm gap-2 rounded-xl',
    lg: 'px-5 py-2.5 text-sm gap-2 rounded-xl',
  };
  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        sizes[size],
        className
      )}
    />
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  size = 'lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  size?: 'md' | 'lg' | 'xl';
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const maxW =
    size === 'md' ? 'max-w-lg' : size === 'xl' ? 'max-w-4xl' : 'max-w-2xl';
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-3 backdrop-blur-sm sm:p-6 no-print"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl',
          maxW
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-navy-900 dark:text-peach-50">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="md">
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl bg-peach-50 p-3.5 text-sm text-navy-800 dark:bg-navy-800 dark:text-peach-100">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-peach-600 dark:text-peach-400" />
          <p>{message}</p>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)] px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-peach-100 text-peach-700 dark:bg-navy-800 dark:text-peach-300">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-navy-900 dark:text-peach-50">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-[var(--text-muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function FormField({
  label,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-navy-800 dark:text-navy-100">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </label>
      {children}
      {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}
      {!error && hint && <p className="text-[11px] text-[var(--text-muted)]">{hint}</p>}
    </div>
  );
}

export function DemoBanner({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={cn(
        'flex items-center gap-2 rounded-xl border border-peach-200 bg-peach-50/80 text-peach-900 dark:border-peach-800/60 dark:bg-peach-950/30 dark:text-peach-100',
        compact ? 'px-3 py-1.5 text-[11px]' : 'px-4 py-2.5 text-xs'
      )}
    >
      <Info className="h-3.5 w-3.5 shrink-0 text-peach-600 dark:text-peach-400" />
      <span>
        <strong>DEMO MODE:</strong> Fictional administrative records only. No real patient data, diagnoses, or external messaging.
      </span>
    </div>
  );
}

export function ToastContainer() {
  const toasts = useCareCircleStore((s) => s.toasts);
  const dismiss = useCareCircleStore((s) => s.dismissToast);
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex max-w-sm flex-col gap-2 no-print">
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-teal-600" />
          ) : t.type === 'error' ? (
            <AlertCircle className="h-4 w-4 text-rose-600" />
          ) : t.type === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-peach-600" />
          ) : (
            <Info className="h-4 w-4 text-navy-600" />
          );
        return (
          <div
            key={t.id}
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-3 shadow-lg"
          >
            <div className="mt-0.5 shrink-0">{icon}</div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-navy-900 dark:text-peach-50">{t.title}</p>
              {t.message && (
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{t.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function BrandLogo({ collapsed = false }: { collapsed?: boolean }) {
  const [imgFailed, setImgFailed] = React.useState(false);
  return (
    <div className="flex items-center gap-2.5">
      {!imgFailed ? (
        <img
          src="/logo.png"
          alt="Legendary One"
          onError={() => setImgFailed(true)}
          className="h-9 w-9 shrink-0 rounded-xl bg-white object-contain p-1 shadow-sm"
        />
      ) : (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-peach-400 text-xs font-extrabold text-navy-950 shadow-sm">
          LO
        </div>
      )}
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-extrabold tracking-tight text-white">
            LEO CareCircle
          </div>
          <div className="truncate text-[10px] font-medium text-peach-200/80">
            Support Centre Admin
          </div>
        </div>
      )}
    </div>
  );
}
