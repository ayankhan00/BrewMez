import { Icon } from './icons';
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { useEffect, useId, useRef, useState } from 'react';

const BUTTON_VARIANTS = {
  primary: 'ambient amb-fillet amb-surface [--amb-albedo:var(--color-brand-700)] text-white hover:[--amb-albedo:var(--color-brand-800)]',
  secondary: 'ambient amb-fillet amb-surface [--amb-albedo:var(--color-stone-50)] text-stone-800 hover:bg-stone-100',
  success: 'ambient amb-fillet bg-green-700 text-white hover:bg-green-800',
  danger: 'ambient amb-fillet bg-red-700 text-white hover:bg-red-800',
  ghost: 'text-stone-700 hover:bg-stone-100',
} as const;

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof BUTTON_VARIANTS;
}) {
  return (
    <button
      {...props}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_VARIANTS[variant]} ${className}`}
    />
  );
}

const CONTROL =
  'min-h-12 w-full rounded-xl ambient amb-surface light-well px-4 py-2 text-base focus-visible:outline-2 focus-visible:outline-brand-600 sm:text-sm disabled:bg-stone-100 disabled:text-stone-600';

interface FieldProps {
  label?: string;
  error?: string | undefined;
  hint?: string;
}

export function Input({
  label,
  error,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & FieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const password = props.type === 'password';
  return (
    <div className="text-sm">
      {label && (
        <label htmlFor={id} className="mb-2 block font-semibold text-stone-700">
          {label}
        </label>
      )}
      <div className="relative">
        <input id={id} {...props} type={password && visible ? 'text' : props.type}
          aria-invalid={error ? true : undefined}
          className={`${CONTROL} ${password ? 'pr-20' : ''} ${error ? 'border-red-400' : ''}`} />
        {password && (
          <button type="button" className="absolute inset-y-0 right-0 rounded-xl px-4 font-semibold text-brand-700 hover:bg-brand-50"
            aria-controls={id} onClick={() => setVisible(value => !value)}>
            {visible ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
      {error ? (
        <p className="mt-2 text-xs text-red-700">{error}</p>
      ) : hint ? (
        <p className="mt-2 text-xs text-stone-600">{hint}</p>
      ) : null}
    </div>
  );
}

export function Select({
  label,
  error,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & FieldProps) {
  const id = useId();
  return (
    <div className="text-sm">
      {label && (
        <label htmlFor={id} className="mb-2 block font-semibold text-stone-700">
          {label}
        </label>
      )}
      <select id={id} {...props} className={`${CONTROL} ${error ? 'border-red-400' : ''}`}>
        {children}
      </select>
      {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}

export function Textarea({
  label,
  error,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps) {
  const id = useId();
  return (
    <div className="text-sm">
      {label && (
        <label htmlFor={id} className="mb-2 block font-semibold text-stone-700">
          {label}
        </label>
      )}
      <textarea id={id} {...props} className={`${CONTROL} ${error ? 'border-red-400' : ''}`} />
      {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-stone-700">
      <input
        type="checkbox"
        className="h-5 w-5"
        checked={checked}
        disabled={disabled}
        aria-label={label ?? 'Active'}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

export function Dialog({
  open,
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    if (!panel.current?.contains(opener)) panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
      if (event.key !== 'Tab' || !panel.current) return;
      const controls = [...panel.current.querySelectorAll<HTMLElement>(
        'button:enabled, a[href], input:enabled, select:enabled, textarea:enabled, [tabindex="0"]',
      )].filter((element) => element.getClientRects().length && element.tabIndex >= 0);
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex animate-fade items-center justify-center bg-stone-900/50 p-4"
      onClick={onClose}
    >
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[92dvh] w-full max-w-lg animate-sheet overflow-y-auto rounded-2xl p-6 text-left ambient amb-surface light-overlay outline-none"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <h2 className="section-title">{title}</h2>
          <button type="button" aria-label="Dismiss dialog" onClick={onClose}
            className="grid size-12 shrink-0 place-items-center rounded-full bg-stone-100 text-stone-800 hover:bg-stone-200">
            <Icon name="close" />
          </button>
        </div>
        <div className="mt-4">{children}</div>
        {footer && <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

export function Alert({
  tone = 'error',
  children,
}: {
  tone?: 'error' | 'warning' | 'info';
  children: ReactNode;
}) {
  const tones = {
    error: 'border-red-200 bg-red-50 text-red-800',
    warning: 'border-amber-200 bg-amber-50 text-amber-900',
    info: 'border-stone-200 bg-stone-100 text-stone-700',
  } as const;
  return <div className={`rounded-lg border px-4 py-2 text-sm ${tones[tone]}`}>{children}</div>;
}

export function Section({
  id,
  pageHeading = false,
  title,
  description,
  actions,
  children,
}: {
  title: string;
  id?: string;
  pageHeading?: boolean;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl border border-stone-200 bg-white p-4 ambient sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-stone-100 pb-4">
        <div className="min-w-0 flex-1 basis-48">
          {pageHeading ? <h1 className="page-title">{title}</h1> : <h2 className="section-title">{title}</h2>}
          {description && <p className="mt-2 text-sm text-stone-600">{description}</p>}
        </div>
        {actions}
      </header>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="animate-pulse space-y-2" role="status" aria-label={label}>
      <div className="h-6 w-1/3 rounded-lg bg-stone-200" />
      <div className="h-24 rounded-lg bg-stone-200" />
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
      <p className="font-medium">Could not load this screen.</p>
      <p className="mt-2">{error instanceof Error ? error.message : 'Unknown error'}</p>
      {onRetry && (
        <Button variant="secondary" className="mt-4" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function UnstableBanner({ label = 'Connection unstable, checking updates every 10 seconds' }) {
  return <div className="bg-amber-50 px-4 py-2 text-center text-sm text-amber-800">{label}</div>;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-stone-300 px-4 py-8 text-center text-sm text-stone-600">
      {children}
    </div>
  );
}

export function OfflineBanner() {
  return (
    <div role="status" className="bg-stone-900 px-4 py-2 text-center text-sm text-white">
      You are offline. Some things may not update.
    </div>
  );
}
