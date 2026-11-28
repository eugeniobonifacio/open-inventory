import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import clsx from 'clsx';
import { Loader2 } from 'lucide-react';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const variants: Record<Variant, string> = {
  primary: 'bg-manage-700 text-white hover:bg-manage-700/90 disabled:bg-manage-700/50',
  secondary: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
  danger: 'border border-red-200 bg-white text-red-700 hover:bg-red-50',
  ghost: 'text-slate-600 hover:bg-slate-100',
};

export function Button({
  variant = 'secondary',
  loading,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || loading}
      className={clsx(
        'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed',
        variants[variant],
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 md:text-sm';

/**
 * Campo con etichetta. Per un singolo input basta il default (<label>).
 * Per controlli composti (selettori con liste e pulsanti) usare `group`: dentro un <label> il
 * browser inoltra i clic sulle opzioni al primo pulsante contenuto, con effetti indesiderati
 * (es. annullare la scelta appena fatta).
 */
export function Field({
  label,
  hint,
  error,
  children,
  className,
  group,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
  group?: boolean;
}) {
  const id = useId();
  const footer = error ? (
    <span className="block text-xs text-red-600">{error}</span>
  ) : (
    hint && <span className="block text-xs text-slate-500">{hint}</span>
  );
  if (group) {
    return (
      <div role="group" aria-labelledby={id} className={clsx('block space-y-1', className)}>
        <span id={id} className="block text-sm font-medium text-slate-700">
          {label}
        </span>
        {children}
        {footer}
      </div>
    );
  }
  return (
    <label className={clsx('block space-y-1', className)}>
      <span className="text-sm font-medium text-slate-700">{label}</span>
      {children}
      {footer}
    </label>
  );
}

export function PageHeader({
  title,
  actions,
  children,
}: {
  title: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold break-words">{title}</h1>
        {children}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500">
      {children}
    </div>
  );
}

export function Spinner() {
  return (
    <div className="flex justify-center p-8 text-slate-400">
      <Loader2 className="size-6 animate-spin" aria-hidden />
    </div>
  );
}

export function PathText({ path, className }: { path: string[]; className?: string }) {
  return (
    <span className={clsx('inline-flex flex-wrap items-center gap-x-1', className)}>
      {path.map((p, i) => (
        <span key={i} className="inline-flex items-center gap-x-1">
          {i > 0 && <span className="text-slate-400">›</span>}
          <span className={i === path.length - 1 ? 'font-medium' : undefined}>{p}</span>
        </span>
      ))}
    </span>
  );
}
