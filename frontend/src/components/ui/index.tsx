import React, { useEffect, useRef } from 'react';
import { AlertTriangle, Loader2, Upload, X } from 'lucide-react';
import { uploadImageFile } from '../../services/api';

/* ==================== BUTTON ==================== */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'jamun' | 'leaf' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  children,
  className = '',
  disabled,
  ...props
}: ButtonProps) {
  const variants: Record<string, string> = {
    primary: 'bg-mango-500 hover:bg-mango-600 text-white shadow-pop',
    secondary: 'bg-gulabi-400 hover:bg-gulabi-500 text-white',
    jamun: 'bg-jamun-500 hover:bg-jamun-600 text-white',
    leaf: 'bg-leaf-500 hover:bg-leaf-600 text-white',
    outline: 'border-2 border-cream-300 bg-white hover:border-mango-400 hover:bg-mango-50 text-ink',
    ghost: 'bg-transparent hover:bg-cream-200/80 text-ink-soft',
    danger: 'bg-rose-600 hover:bg-rose-700 text-white',
  };
  const sizes: Record<string, string> = {
    sm: 'text-xs px-3 py-1.5 rounded-xl gap-1.5',
    md: 'text-sm px-4 py-2.5 rounded-xl gap-2',
    lg: 'text-base px-6 py-3 rounded-2xl gap-2',
  };
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-semibold transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-mango-400 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

/* ==================== INPUTS ==================== */
export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, className = '', id, ...props }, ref) => {
    const inputId = id || props.name;
    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-ink mb-1.5">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          {...props}
          className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-light transition focus:outline-none focus:ring-2 focus:ring-mango-400 focus:border-mango-400 ${
            error ? 'border-rose-400 focus:ring-rose-300' : 'border-cream-300'
          } ${className}`}
        />
        {error ? (
          <p className="mt-1 text-xs text-rose-600">{error}</p>
        ) : hint ? (
          <p className="mt-1 text-xs text-ink-muted">{hint}</p>
        ) : null}
      </div>
    );
  },
);
Input.displayName = 'Input';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, className = '', id, ...props }, ref) => {
    const inputId = id || props.name;
    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-ink mb-1.5">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={inputId}
          rows={3}
          {...props}
          className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-light transition focus:outline-none focus:ring-2 focus:ring-mango-400 focus:border-mango-400 ${
            error ? 'border-rose-400 focus:ring-rose-300' : 'border-cream-300'
          } ${className}`}
        />
        {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
      </div>
    );
  },
);
Textarea.displayName = 'Textarea';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, className = '', id, children, ...props }, ref) => {
    const inputId = id || props.name;
    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-ink mb-1.5">
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={inputId}
          {...props}
          className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-ink transition focus:outline-none focus:ring-2 focus:ring-mango-400 focus:border-mango-400 ${
            error ? 'border-rose-400' : 'border-cream-300'
          } ${className}`}
        >
          {children}
        </select>
        {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
      </div>
    );
  },
);
Select.displayName = 'Select';

/* ==================== CARD ==================== */
export function Card({
  children,
  className = '',
  hover = false,
}: {
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl bg-white border border-cream-200/90 shadow-card ${
        hover ? 'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-warm hover:border-mango-200' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

/* ==================== BADGES & STATUS PILLS ==================== */
export function Badge({
  children,
  tone = 'cream',
  className = '',
}: {
  children: React.ReactNode;
  tone?: 'mango' | 'gulabi' | 'jamun' | 'leaf' | 'cream' | 'ink' | 'rose';
  className?: string;
}) {
  const tones: Record<string, string> = {
    mango: 'bg-mango-100 text-mango-700 border-mango-200',
    gulabi: 'bg-gulabi-100 text-gulabi-600 border-gulabi-200',
    jamun: 'bg-jamun-100 text-jamun-700 border-jamun-200',
    leaf: 'bg-leaf-100 text-leaf-700 border-leaf-200',
    cream: 'bg-cream-200 text-ink-soft border-cream-300',
    ink: 'bg-ink text-white border-ink',
    rose: 'bg-rose-100 text-rose-700 border-rose-200',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, { label: string; tone: 'mango' | 'gulabi' | 'jamun' | 'leaf' | 'cream' | 'rose' }> = {
    available: { label: 'Available', tone: 'leaf' },
    active: { label: 'Active', tone: 'leaf' },
    reserved: { label: 'Reserved', tone: 'mango' },
    partially_funded: { label: 'In Progress', tone: 'mango' },
    funded: { label: 'Funded', tone: 'jamun' },
    fulfilled: { label: 'Fulfilled', tone: 'jamun' },
    sold: { label: 'Sold', tone: 'jamun' },
    archived: { label: 'Archived', tone: 'cream' },
    completed: { label: 'Completed', tone: 'leaf' },
    cancelled: { label: 'Cancelled', tone: 'rose' },
    expired: { label: 'Expired', tone: 'cream' },
    requested: { label: 'Requested', tone: 'mango' },
    accepted: { label: 'Accepted', tone: 'jamun' },
    picked_up: { label: 'In Transit', tone: 'gulabi' },
    delivered: { label: 'Delivered', tone: 'leaf' },
    open: { label: 'Open', tone: 'rose' },
    resolved: { label: 'Resolved', tone: 'leaf' },
    dismissed: { label: 'Dismissed', tone: 'cream' },
  };
  const info = map[status] || { label: status.replace(/_/g, ' '), tone: 'cream' };
  return <Badge tone={info.tone}>{info.label}</Badge>;
}

/* ==================== PROGRESS BAR ==================== */
export function ProgressBar({
  value,
  max = 100,
  color = 'mango',
  className = '',
}: {
  value: number;
  max?: number;
  color?: 'mango' | 'leaf' | 'jamun' | 'gulabi';
  className?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0;
  const barColors: Record<string, string> = {
    mango: 'bg-mango-500',
    leaf: 'bg-leaf-500',
    jamun: 'bg-jamun-500',
    gulabi: 'bg-gulabi-400',
  };
  return (
    <div className={`h-2.5 w-full overflow-hidden rounded-full bg-cream-200 ${className}`}>
      <div
        className={`h-full rounded-full transition-all duration-300 ${barColors[color]}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/* ==================== STAT CARD ==================== */
export function StatCard({
  label,
  value,
  sub,
  icon,
  tone = 'mango',
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ReactNode;
  tone?: 'mango' | 'gulabi' | 'jamun' | 'leaf';
}) {
  const bg: Record<string, string> = {
    mango: 'bg-mango-100 text-mango-700',
    gulabi: 'bg-gulabi-100 text-gulabi-600',
    jamun: 'bg-jamun-100 text-jamun-700',
    leaf: 'bg-leaf-100 text-leaf-700',
  };
  return (
    <Card className="p-4 sm:p-5 flex items-start justify-between gap-3">
      <div>
        <p className="text-xs font-medium text-ink-muted uppercase tracking-wide">{label}</p>
        <p className="text-2xl sm:text-3xl font-display font-bold text-ink mt-1">{value}</p>
        {sub && <p className="text-xs text-ink-muted mt-1">{sub}</p>}
      </div>
      <div className={`p-2.5 rounded-2xl shrink-0 ${bg[tone]}`}>{icon}</div>
    </Card>
  );
}

/* ==================== PAGE HEADER ==================== */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
      <div>
        {eyebrow && (
          <p className="text-xs font-bold uppercase tracking-wider text-jamun-500 mb-1">{eyebrow}</p>
        )}
        <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-ink">{title}</h1>
        {subtitle && <p className="text-sm text-ink-muted mt-1 max-w-2xl">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ==================== MODAL ==================== */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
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
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/45 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        className={`w-full ${maxWidth} rounded-3xl bg-cream-50 border border-cream-200 shadow-warm max-h-[90vh] flex flex-col overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-cream-200 bg-white">
          <div>
            <h2 className="text-lg font-display font-bold text-ink">{title}</h2>
            {subtitle && <p className="text-xs text-ink-muted mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-xl text-ink-muted hover:bg-cream-200 hover:text-ink transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto scrollbar-thin">{children}</div>
      </div>
    </div>
  );
}

/* ==================== CONFIRM DIALOG ==================== */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  variant = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: 'danger' | 'primary';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <div className="flex items-start gap-3 mb-5">
        <div className="p-2 rounded-xl bg-rose-100 text-rose-600 shrink-0">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <p className="text-sm text-ink-soft leading-relaxed">{message}</p>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel} disabled={loading}>
          Cancel
        </Button>
        <Button variant={variant} loading={loading} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

/* ==================== EMPTY / LOADING / ERROR ==================== */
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
    <Card className="p-10 text-center flex flex-col items-center justify-center border-dashed border-2 border-cream-300 bg-cream-50/70">
      <div className="p-3.5 rounded-2xl bg-mango-100 text-mango-700 mb-3">{icon}</div>
      <h3 className="text-lg font-display font-bold text-ink">{title}</h3>
      <p className="text-sm text-ink-muted max-w-md mt-1 mb-4">{description}</p>
      {action}
    </Card>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-cream-200/80 ${className}`} />;
}

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="py-14 flex flex-col items-center justify-center gap-3 text-ink-muted">
      <Loader2 className="h-7 w-7 animate-spin text-mango-500" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Card className="p-6 border-gulabi-200 bg-gulabi-50/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 text-gulabi-600 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-ink">Something went wrong</p>
          <p className="text-xs text-ink-soft mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </Card>
  );
}

/* ==================== IMAGE UPLOAD ==================== */
export function ImageUpload({
  label = 'Upload image (optional)',
  value,
  onChange,
}: {
  label?: string;
  value?: string;
  onChange: (url: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const handleFile = async (file?: File) => {
    if (!file) return;
    setErr(null);
    setUploading(true);
    try {
      const res = await uploadImageFile(file);
      onChange(res.url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <label className="block text-sm font-medium text-ink mb-1.5">{label}</label>
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => void handleFile(e.target.files?.[0])}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={uploading}
          icon={<Upload className="h-4 w-4" />}
          onClick={() => inputRef.current?.click()}
        >
          {value ? 'Change photo' : 'Choose photo'}
        </Button>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-xs font-medium text-rose-600 hover:underline"
          >
            Remove
          </button>
        )}
        <span className="text-xs text-ink-muted">PNG, JPG, WebP · max 5 MB</span>
      </div>
      {err && <p className="mt-1 text-xs text-rose-600">{err}</p>}
      {value && (
        <div className="mt-2 h-24 w-36 overflow-hidden rounded-xl border border-cream-200 bg-white">
          <img src={value} alt="Preview" className="h-full w-full object-cover" />
        </div>
      )}
    </div>
  );
}
