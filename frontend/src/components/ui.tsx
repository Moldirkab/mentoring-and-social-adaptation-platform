import {
  useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode, type InputHTMLAttributes,
  type KeyboardEvent, type TextareaHTMLAttributes, type SelectHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n/I18nProvider';

// ---------- buttons ----------

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
export function Button({
  variant = 'primary', busy = false, children, className = '', small = false, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean; small?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      className={`btn btn--${variant}${small ? ' btn--small' : ''} ${className}`}
      disabled={rest.disabled || busy}
      aria-busy={busy || undefined}
    >
      {busy && <span className="spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}

// ---------- form fields ----------

interface FieldShellProps { label: string; error?: string; hint?: string; required?: boolean; children: (ids: { id: string; describedBy?: string }) => ReactNode }
export function FieldShell({ label, error, hint, required, children }: FieldShellProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`field${error ? ' field--error' : ''}`}>
      <label htmlFor={id} className="field-label">
        {label}
        {required && <span className="field-required" aria-hidden="true"> *</span>}
      </label>
      {children({ id, describedBy })}
      {hint && <p id={hintId} className="field-hint">{hint}</p>}
      {error && <p id={errorId} className="field-error" role="alert">{error}</p>}
    </div>
  );
}

export function TextField({ label, error, hint, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) {
  return (
    <FieldShell label={label} error={error} hint={hint} required={rest.required}>
      {({ id, describedBy }) => <input id={id} aria-describedby={describedBy} aria-invalid={!!error || undefined} className="input" {...rest} />}
    </FieldShell>
  );
}

/** Password with a button that shows what was typed. */
export function PasswordField({ label, error, hint, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string; error?: string; hint?: string }) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  return (
    <FieldShell label={label} error={error} hint={hint} required={rest.required}>
      {({ id, describedBy }) => (
        <div className="password">
          <input id={id} aria-describedby={describedBy} aria-invalid={!!error || undefined} className="input" autoCapitalize="none" spellCheck={false} {...rest} type={visible ? 'text' : 'password'} />
          <button type="button" className="password-toggle" aria-controls={id} aria-label={`${t(visible ? 'auth.hidePassword' : 'auth.showPassword')}: ${label}`} onClick={() => setVisible((v) => !v)}>
            {t(visible ? 'auth.hidePassword' : 'auth.showPassword')}
          </button>
        </div>
      )}
    </FieldShell>
  );
}

export function TextArea({ label, error, hint, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string; hint?: string }) {
  return (
    <FieldShell label={label} error={error} hint={hint} required={rest.required}>
      {({ id, describedBy }) => <textarea id={id} aria-describedby={describedBy} aria-invalid={!!error || undefined} className="input" rows={4} {...rest} />}
    </FieldShell>
  );
}

export function SelectField({ label, error, hint, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string; hint?: string }) {
  return (
    <FieldShell label={label} error={error} hint={hint} required={rest.required}>
      {({ id, describedBy }) => (
        <select id={id} aria-describedby={describedBy} aria-invalid={!!error || undefined} className="input" {...rest}>
          {children}
        </select>
      )}
    </FieldShell>
  );
}

/** Group of toggle chips (checkboxes) with a legend and error message. */
export function ChipGroup<T extends string>({
  legend, options, value, onChange, labelFor, error, required,
}: { legend: string; options: readonly T[]; value: T[]; onChange: (next: T[]) => void; labelFor: (v: T) => string; error?: string; required?: boolean }) {
  const id = useId();
  return (
    <fieldset className={`field chips${error ? ' field--error' : ''}`} aria-describedby={error ? `${id}-err` : undefined}>
      <legend className="field-label">{legend}{required && <span className="field-required" aria-hidden="true"> *</span>}</legend>
      <div className="chip-row">
        {options.map((o) => {
          const checked = value.includes(o);
          return (
            <label key={o} className={`chip${checked ? ' chip--on' : ''}`}>
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onChange(checked ? value.filter((v) => v !== o) : [...value, o])}
              />
              {labelFor(o)}
            </label>
          );
        })}
      </div>
      {error && <p id={`${id}-err`} className="field-error" role="alert">{error}</p>}
    </fieldset>
  );
}

// ---------- status displays ----------

export function Badge({ tone = 'neutral', children }: { tone?: 'neutral' | 'gold' | 'teal' | 'danger' | 'lavender'; children: ReactNode }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const pct = Math.round(value * 100);
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}>
      <span className="progress-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

// ---------- tabs ----------

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string }[]; value: T; onChange: (id: T) => void; label: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = (index + dir + tabs.length) % tabs.length;
    onChange(tabs[next].id);
    refs.current[next]?.focus();
  };
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((tab, i) => (
        <button
          key={tab.id}
          ref={(el) => { refs.current[i] = el; }}
          role="tab"
          type="button"
          id={`tab-${tab.id}`}
          aria-selected={tab.id === value}
          aria-controls="tab-panel"
          tabIndex={tab.id === value ? 0 : -1}
          className="tab"
          onClick={() => onChange(tab.id)}
          onKeyDown={(e) => onKey(e, i)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

// ---------- modal ----------

export function Modal({
  open, onClose, title, children, footer, wide = false, dismissible = true,
}: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean; /** false: only the buttons of the footer close it. */ dismissible?: boolean }) {
  const { t } = useI18n();
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const first = panel.current?.querySelector<HTMLElement>('[data-autofocus], input, textarea, select, button:not(.modal-close)');
    (first ?? panel.current)?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (dismissible) onCloseRef.current();
      }
      if (e.key === 'Tab' && panel.current) {
        const items = [...panel.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => !el.hasAttribute('disabled'));
        if (!items.length) return;
        const firstEl = items[0];
        const lastEl = items[items.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-open');
      previous?.focus?.();
    };
  }, [open, dismissible]);

  if (!open) return null;
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => dismissible && e.target === e.currentTarget && onClose()}>
      <div ref={panel} className={`modal${wide ? ' modal--wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          {dismissible && <button type="button" className="modal-close" onClick={onClose} aria-label={t('actions.close')}>×</button>}
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open, title, text, confirmLabel, onConfirm, onCancel, danger = false, busy = false, children,
}: { open: boolean; title: string; text: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void; danger?: boolean; busy?: boolean; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} data-autofocus>{t('actions.cancel')}</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} busy={busy}>{confirmLabel}</Button>
        </>
      }
    >
      <p>{text}</p>
      {children}
    </Modal>
  );
}
