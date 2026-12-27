import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminErrorKey, fullName, useAdminApi, type Account, type AccountKind, type Organisation } from '../../api/adminApi';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { textToCity } from '../apply/form';
import { useLabels } from '../../i18n/labels';

/** Organisations and the accounts of their people for all administrator pages. New records are added without loading everything again. */
export function useDirectory() {
  const api = useAdminApi();
  const { intlLocale } = useI18n();
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [accounts, setAccounts] = useState<Record<AccountKind, Account[]>>({ coordinators: [], staff: [] });
  const [status, setStatus] = useState<'loading' | 'ready' | MessageKey>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let left = false;
    setStatus('loading');
    Promise.all([api.listOrganisations(), api.listAccounts('coordinators'), api.listAccounts('staff')]).then(
      ([o, coordinators, staff]) => {
        if (left) return;
        setOrganisations(o);
        setAccounts({ coordinators, staff });
        setStatus('ready');
      },
      (error) => { if (!left) setStatus(adminErrorKey(error)); },
    );
    return () => { left = true; };
  }, [api, attempt]);

  const sorted = useMemo(() => {
    const { compare } = new Intl.Collator(intlLocale, { numeric: true });
    const byName = (all: Account[]) => [...all].sort((a, b) => compare(fullName(a), fullName(b)));
    return {
      organisations: [...organisations].sort((a, b) => compare(a.name, b.name)),
      accounts: { coordinators: byName(accounts.coordinators), staff: byName(accounts.staff) },
    };
  }, [organisations, accounts, intlLocale]);

  return {
    ...sorted,
    status,
    retry: useCallback(() => setAttempt((n) => n + 1), []),
    addOrganisation: (o: Organisation) => setOrganisations((all) => [...all, o]),
    /** Adds an account, or replaces the one with the same id. */
    saveAccount: (kind: AccountKind, account: Account) => setAccounts((all) => ({ ...all, [kind]: [...all[kind].filter((x) => x.id !== account.id), account] })),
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
