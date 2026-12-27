import { useId } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { useLabels } from '../i18n/labels';
import { DAY_PARTS, type Slot } from '../api/types';

/** Weekly availability grid: seven days × three parts of the day. */
export function SlotPicker({ legend, value, onChange, error }: { legend: string; value: Slot[]; onChange: (next: Slot[]) => void; error?: string }) {
  const { weekdayName } = useI18n();
  const labels = useLabels();
  const id = useId();
  const toggle = (slot: Slot) => onChange(value.includes(slot) ? value.filter((s) => s !== slot) : [...value, slot]);
  return (
    <fieldset className={`field${error ? ' field--error' : ''}`} aria-describedby={error ? `${id}-err` : undefined}>
      <legend className="field-label">{legend}<span className="field-required" aria-hidden="true"> *</span></legend>
      <div className="slot-grid-wrap">
        <table className="slot-grid">
          <thead>
            <tr>
              <td />
              {DAY_PARTS.map((p) => <th key={p} scope="col">{labels.dayPart(p)}</th>)}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 7 }, (_, day) => (
              <tr key={day}>
                <th scope="row">{weekdayName(day)}</th>
                {DAY_PARTS.map((part) => {
                  const slot = `${day}-${part}` as Slot;
                  return (
                    <td key={part}>
                      <input type="checkbox" className="slot-check" checked={value.includes(slot)} onChange={() => toggle(slot)} aria-label={labels.slot(slot)} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && <p id={`${id}-err`} className="field-error" role="alert">{error}</p>}
    </fieldset>
  );
}
