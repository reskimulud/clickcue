import { useCallback, useEffect, useRef, useState } from 'react';
import {
  changeAccount,
  googleUrl,
  readAccount,
  type AccountAction,
  type Identity,
} from '@/lib/accounts';
import type { StudioProject } from './useProject';

type Session = Identity | 'checking' | 'unavailable' | 'expired' | 'signedOut';
const marker = 'clickcue:had-session';

// The API returns null for both a first visit and an expired cookie. Remember only
// whether this tab previously had a session, never an email, ID or credential.
function remembered() {
  try {
    return sessionStorage.getItem(marker) === '1';
  } catch {
    return false;
  }
}

function callbackMessage() {
  const outcome = new URLSearchParams(location.search).get('account');
  if (outcome === 'cancelled' || outcome === 'error') return outcome;
  return '';
}

export function useAccount(flushSave: StudioProject['flushSave'], sync: StudioProject['sync']) {
  const [session, setSession] = useState<Session>('checking');
  const [message, setMessage] = useState(callbackMessage);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const active = useRef<AbortController | null>(null);
  const hadSession = useRef(false);

  const remember = useCallback((value: boolean) => {
    hadSession.current = value;
    try {
      if (value) sessionStorage.setItem(marker, '1');
      else sessionStorage.removeItem(marker);
    } catch {
      // The in-memory marker still works until reload.
    }
  }, []);

  const refresh = useCallback(() => {
    if (submitting.current) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    return readAccount(controller.signal).then(
      (user) => {
        if (controller.signal.aborted) return;
        if (user) remember(true);
        const ready =
          !user && hadSession.current ? sync?.offline(true) : sync?.session(user?.id ?? null);
        void ready?.catch(() => setMessage('syncFailed'));
        setSession(user ?? (hadSession.current ? 'expired' : 'signedOut'));
      },
      () => {
        if (controller.signal.aborted) return;
        setSession('unavailable');
        void sync?.offline().catch(() => setMessage('syncFailed'));
      },
    );
  }, [remember, sync]);

  useEffect(() => {
    hadSession.current = remembered();
    if (callbackMessage()) {
      const url = new URL(location.href);
      url.searchParams.delete('account');
      history.replaceState(history.state, '', url);
    }
    void refresh();
    return () => active.current?.abort();
  }, [refresh]);

  useEffect(() => {
    const check = () => void refresh();
    window.addEventListener('online', check);
    window.addEventListener('focus', check);
    window.addEventListener('pageshow', check);
    return () => {
      window.removeEventListener('online', check);
      window.removeEventListener('focus', check);
      window.removeEventListener('pageshow', check);
    };
  }, [refresh]);

  const user = typeof session === 'object' ? session : null;

  async function run(action: AccountAction | 'signIn') {
    if (submitting.current) return;
    submitting.current = true;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setBusy(true);
    setMessage('');
    try {
      const saved = action === 'signIn' ? await flushSave().catch(() => null) : null;
      if (signal.aborted) return;
      if (action === 'signIn' && !saved) return setMessage('saveFailed');

      // Account selection starts a new session. Revoke the current one first.
      if (user) {
        const result = await changeAccount(
          action === 'signIn' ? 'sign-out' : action,
          user.id,
          signal,
        );
        if (signal.aborted) return;
        if (result === 'changed') {
          setMessage('changed');
          setSession('checking');
          submitting.current = false;
          setBusy(false);
          return void refresh();
        }
        if (result === 'recent') return setMessage('recent');
        if (result === 'expired') {
          void sync?.offline(true).catch(() => setMessage('syncFailed'));
          return setSession('expired');
        }
        if (action === 'revoke-other-sessions') return setMessage('revoked');
        remember(false);
        setSession('signedOut');
        try {
          await sync?.session(null, action === 'delete-user' ? user.id : undefined);
        } catch {
          return setMessage('syncFailed');
        }
        if (action === 'delete-user') return setMessage('deleted');
      }
      if (saved) {
        const url = await googleUrl(signal);
        if (signal.aborted) return;
        if (!saved()) return setMessage('saveFailed');
        window.location.assign(url);
      }
    } catch {
      if (!signal.aborted) setSession('unavailable');
    } finally {
      if (!signal.aborted) {
        submitting.current = false;
        setBusy(false);
      }
    }
  }

  function dismiss() {
    if (submitting.current) {
      submitting.current = false;
      active.current?.abort();
      setBusy(false);
      void refresh();
    }
    setMessage('');
  }

  function check() {
    setSession('checking');
    void refresh();
  }

  return { user, session, busy, message, check, run, dismiss };
}
