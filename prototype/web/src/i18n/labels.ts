import { useI18n, type MessageKey } from './I18nProvider';
import type { City, DayPart, Interest, MeetingFormat, Slot } from '../api/types';

/** Labels for the fixed vocabularies stored as ids in the data. */
export function useLabels() {
  const { t, weekdayName } = useI18n();
  return {
    interest: (id: Interest) => t(`interest.${id}` as MessageKey),
    city: (id: City) => t(`city.${id}` as MessageKey),
    format: (id: MeetingFormat) => t(`format.${id}` as MessageKey),
    dayPart: (id: DayPart) => t(`dayPart.${id}` as MessageKey),
    slot: (slot: Slot) => {
      const [day, part] = slot.split('-') as [string, DayPart];
      return `${weekdayName(Number(day))}, ${t(`dayPart.${part}` as MessageKey)}`;
    },
  };
}
