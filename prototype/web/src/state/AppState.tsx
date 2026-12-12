import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MockApi, ApiError } from '../api/mockApi';
import type { User } from '../api/types';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';

// ---------- API ----------

const ApiContext = createContext<MockApi | null>(null);

export function useApi(): MockApi {
  const api = useContext(ApiContext);
  if (!api) throw new Error('useApi outside provider');
  return api;
}

// ---------- toasts ----------

export type ToastTone = 'success' | 'error' | 'info';
interface Toast { id: number; tone: ToastTone; text: string }
interface ToastValue { toast: (tone: ToastTone, text: string) => void; toasts: Toast[]; dismiss: (id: number) => void }
const ToastContext = createContext<ToastValue | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast outside provider');
  return ctx;
}

// ---------- session ----------

const SESSION_KEY = 'msap.session';

interface SessionValue {
  user: User | null;
  restoring: boolean;
  signIn: (user: User) => void;
  signOut: () => void;
  refreshUser: () => Promise<void>;
  unread: number;
  refreshUnread: () => void;
}
const SessionContext = createContext<SessionValue | null>(null);

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession outside provider');
  return ctx;
}

export function AppStateProvider({ children, api: injected }: { children: ReactNode; api?: MockApi }) {
  const api = useMemo(() => injected ?? new MockApi(), [injected]);
  const { lang, setLang } = useI18n();

  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextToast = useRef(1);
  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);
  const toast = useCallback((tone: ToastTone, text: string) => {
    const id = nextToast.current++;
    setToasts((ts) => [...ts.slice(-3), { id, tone, text }]);
    setTimeout(() => dismiss(id), tone === 'error' ? 8000 : 5000);
  }, [dismiss]);

  const [user, setUser] = useState<User | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [unread, setUnread] = useState(0);

  const refreshUnread = useCallback(() => {
    setUnread(user ? api.unreadCount(user.id) : 0);
  }, [api, user]);

  useEffect(refreshUnread, [refreshUnread]);

  useEffect(() => {
    let id: string | null = null;
    try {
      id = localStorage.getItem(SESSION_KEY);
    } catch {
      /* no saved session */
    }
    if (!id) {
      setRestoring(false);
      return;
    }
    const wasSimulating = api.simulateErrors;
    // Restoring a session should not fail because of the error simulator.
    if (wasSimulating) api.setSimulateErrors(false);
    api.getUser(id)
      .then(setUser)
      .catch(() => localStorage.removeItem(SESSION_KEY))
      .finally(() => {
        if (wasSimulating) api.setSimulateErrors(true);
        setRestoring(false);
      });
  }, [api]);

  const signIn = useCallback((u: User) => {
    setUser(u);
    try {
      localStorage.setItem(SESSION_KEY, u.id);
    } catch {
      /* session lasts for this visit only */
    }
    // A language saved in the profile wins over the device choice at sign-in.
    if (u.language) setLang(u.language);
  }, [setLang]);

  const signOut = useCallback(() => {
    setUser(null);
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const refreshUser = useCallback(async () => {
    if (user) setUser(await api.getUser(user.id));
  }, [api, user]);

  // Keep the profile's preferred language in sync with the switcher (FR-15).
  useEffect(() => {
    if (user && user.language !== lang) {
      api.saveLanguagePreference(user.id, lang);
      setUser({ ...user, language: lang });
    }
  }, [api, lang, user]);

  const session = useMemo(
    () => ({ user, restoring, signIn, signOut, refreshUser, unread, refreshUnread }),
    [user, restoring, signIn, signOut, refreshUser, unread, refreshUnread],
  );

  return (
    <ApiContext.Provider value={api}>
      <ToastContext.Provider value={{ toast, toasts, dismiss }}>
        <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
      </ToastContext.Provider>
    </ApiContext.Provider>
  );
}

// ---------- data loading ----------

export type LoadState<T> =
  | { status: 'loading'; data?: undefined; error?: undefined }
  | { status: 'error'; data?: undefined; error: unknown }
  | { status: 'ready'; data: T; error?: undefined };

export function useLoad<T>(loader: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<LoadState<T>>({ status: 'loading' });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    loader().then(
      (data) => alive && setState({ status: 'ready', data }),
      (error) => alive && setState({ status: 'error', error }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  const setData = useCallback((fn: (prev: T) => T) => {
    setState((s) => (s.status === 'ready' ? { status: 'ready', data: fn(s.data) } : s));
  }, []);
  return { ...state, reload, setData };
}

/** Message key for an API error, so every failure has an understandable text. */
export function errorKey(error: unknown): MessageKey {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'invalid_credentials': return 'errors.invalidCredentials';
      case 'conflict': return 'errors.conflict';
      case 'forbidden': return 'errors.forbidden';
      case 'not_found': return 'errors.notFound';
      default: return 'errors.network';
    }
  }
  return 'errors.network';
}

/** Runs a write, shows a toast for the result, and tracks a busy flag. */
export function useAction() {
  const { toast } = useToast();
  const { t } = useI18n();
  const { refreshUnread } = useSession();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async <T,>(fn: () => Promise<T>, successKey?: MessageKey): Promise<T | undefined> => {
    setBusy(true);
    try {
      const result = await fn();
      if (successKey) toast('success', t(successKey));
      return result;
    } catch (error) {
      toast('error', t(errorKey(error)));
      return undefined;
    } finally {
      setBusy(false);
      refreshUnread();
    }
  }, [toast, t, refreshUnread]);
  return { run, busy };
}
