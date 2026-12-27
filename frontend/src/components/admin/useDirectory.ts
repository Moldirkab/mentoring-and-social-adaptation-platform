import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminErrorKey, fullName, useAdminApi, type Coordinator, type Organisation } from '../../api/adminApi';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { textToCity } from '../apply/form';
import { useLabels } from '../../i18n/labels';

/** Organisations and coordinators for both administrator pages. New records are added without loading everything again. */
export function useDirectory() {
  const api = useAdminApi();
  const { intlLocale } = useI18n();
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [coordinators, setCoordinators] = useState<Coordinator[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | MessageKey>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let left = false;
    setStatus('loading');
    Promise.all([api.listOrganisations(), api.listCoordinators()]).then(
      ([o, c]) => {
        if (left) return;
        setOrganisations(o);
        setCoordinators(c);
        setStatus('ready');
      },
      (error) => { if (!left) setStatus(adminErrorKey(error)); },
    );
    return () => { left = true; };
  }, [api, attempt]);

  const sorted = useMemo(() => {
    const { compare } = new Intl.Collator(intlLocale, { numeric: true });
    return {
      organisations: [...organisations].sort((a, b) => compare(a.name, b.name)),
      coordinators: [...coordinators].sort((a, b) => compare(fullName(a), fullName(b))),
    };
  }, [organisations, coordinators, intlLocale]);

  return {
    ...sorted,
    status,
    retry: useCallback(() => setAttempt((n) => n + 1), []),
    addOrganisation: (o: Organisation) => setOrganisations((all) => [...all, o]),
    /** Adds a coordinator, or replaces the one with the same id. */
    saveCoordinator: (c: Coordinator) => setCoordinators((all) => [...all.filter((x) => x.id !== c.id), c]),
  };
}

export const matches = (query: string, ...values: string[]) =>
  values.some((v) => v.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));

/** Known cities are stored in English; other names are shown as they were typed. */
export function useCityName() {
  const labels = useLabels();
  return (text: string) => {
    const city = textToCity(text);
    return city ? labels.city(city) : text;
  };
}
