import { useId } from 'react';

/** Checkbox with its own error message, for confirmations and consent. */
export function CheckField({ label, checked, onChange, error }: { label: string; checked: boolean; onChange: (checked: boolean) => void; error?: string }) {
  const id = useId();
  return (
    <div className={error ? 'field--error' : undefined}>
      <label className={`check${error ? ' check--error' : ''}`}>
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          required
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${id}-err` : undefined}
        />
        <span>{label}<span className="field-required" aria-hidden="true"> *</span></span>
      </label>
      {error && <p id={`${id}-err`} className="field-error" role="alert">{error}</p>}
    </div>
  );
}
