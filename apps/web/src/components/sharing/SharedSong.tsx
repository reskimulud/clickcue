'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Brand from '@/components/Brand';
import LanguageToggle from '@/components/LanguageToggle';
import { downloadBytes, slugify } from '@/components/studio/files';
import { buildMcue, MCUE_EXTENSION } from '@/lib/mcue';
import { sharedApi, SyncError } from '@/lib/cloudApi';
import { backupLocal, copyShared, readLocal, saveCopy } from '@/lib/sharing';
import type { Loaded } from '@/lib/songSync';
import { ProjectChanged } from '@/lib/storage';
import SongSummary from './SongSummary';
import { useText } from './useText';

type Local = Awaited<ReturnType<typeof readLocal>>;
type Shared = Awaited<ReturnType<ReturnType<typeof sharedApi>['song']>>;

function problem(error: unknown) {
  if (!(error instanceof SyncError)) return 'shared.rejected';
  return error.reason === 'signed-out' ? 'shared.waiting' : 'shared.' + error.reason;
}

function saveFile({ project, audio }: Loaded) {
  downloadBytes(
    buildMcue(project, audio),
    slugify(project.song.title) + MCUE_EXTENSION,
    'application/zip',
  );
}

function watchCode(changed: () => void) {
  window.addEventListener('hashchange', changed);
  return () => window.removeEventListener('hashchange', changed);
}

export default function SharedSong() {
  const { tt, locale, changeLocale } = useText();
  const code = useSyncExternalStore(
    watchCode,
    () => location.hash.slice(1),
    () => '',
  );
  const [tries, setTries] = useState(0);
  return (
    <main className="shared-page">
      <header>
        <Brand locale={locale} />
        <LanguageToggle locale={locale} onChange={changeLocale} label={tt('shared.language')} />
      </header>
      <Version key={tries + ':' + code} code={code} retry={() => setTries(tries + 1)} />
      <footer>
        <details>
          <summary>{tt('shared.privacy')}</summary>
          <p>{tt('shared.notice')}</p>
        </details>
        <a href="mailto:reski.mulud@gmail.com">{tt('shared.report')}</a>
      </footer>
    </main>
  );
}

function Version({ code, retry }: { code: string; retry: () => void }) {
  const router = useRouter();
  const { tt, date } = useText();
  const [shared, setShared] = useState<Shared>();
  const [failure, setFailure] = useState('');
  const [local, setLocal] = useState<Local | 'unknown'>();
  const [checks, setChecks] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    async function load() {
      if (!code) throw new SyncError('removed');
      if (
        process.env.CLICKCUE_SHARING !== 'on' ||
        !['localhost', '127.0.0.1'].includes(location.hostname)
      )
        throw new SyncError('waiting');
      return sharedApi(code, signal).song();
    }
    void load().then(
      (song) => {
        if (!signal.aborted) setShared(song);
      },
      (error) => {
        if (!signal.aborted) setFailure(problem(error));
      },
    );
    return () => controller.abort();
  }, [code]);

  useEffect(() => {
    if (!shared) return;
    let active = true;
    void readLocal().then(
      (value) => {
        if (active) setLocal(value);
      },
      () => {
        if (active) setLocal('unknown');
      },
    );
    return () => {
      active = false;
    };
  }, [checks, shared]);

  function checkAgain() {
    setLocal(undefined);
    setChecks((n) => n + 1);
  }

  const checked = local && local !== 'unknown' ? local : undefined;
  async function copy(open: boolean) {
    const signal = request.current?.signal;
    if (!signal || !shared || busy || (open && !checked)) return;
    setBusy(true);
    setNotice('shared.saving');
    try {
      const song = await copyShared(sharedApi(code, signal), shared.content, signal, !!checked);
      if (signal.aborted || location.hash.slice(1) !== code) return;
      if (open) {
        await saveCopy(song, checked?.current, signal);
        if (!signal.aborted) router.push('/studio');
        return;
      } else saveFile(song);
      setNotice('');
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof ProjectChanged) {
        setNotice('shared.changed');
        checkAgain();
      } else {
        const message = problem(error);
        if (message === 'shared.removed' || message === 'shared.outdated') setFailure(message);
        else setNotice(message);
      }
    }
    setBusy(false);
  }
  async function backup() {
    setBusy(true);
    try {
      const song = await backupLocal();
      if (song) saveFile(song);
      setLocal({ current: song?.project });
    } catch {
      setLocal('unknown');
    } finally {
      setBusy(false);
    }
  }
  if (failure)
    return (
      <section className="shared-error">
        <h1>{tt('shared.eyebrow')}</h1>
        <p role="alert">{tt(failure)}</p>
        {failure === 'shared.waiting' && (
          <button type="button" className="btn primary" onClick={retry}>
            {tt('shared.retry')}
          </button>
        )}
      </section>
    );
  if (!shared) return <p role="status">{tt('shared.loading')}</p>;
  const existing = checked?.current;
  const title = existing?.song.title || tt('sync.untitled');
  return (
    <div className="shared-layout">
      <div className="shared-title">
        <span className="eyebrow">{tt('shared.eyebrow')}</span>
        <h1>{shared.content.song.title || tt('sync.untitled')}</h1>
        <p>{tt('shared.read-only')}</p>
      </div>
      <aside className="shared-actions" aria-labelledby="copy-title">
        <h2 id="copy-title">{tt('shared.copyTitle')}</h2>
        {!local && <p role="status">{tt('shared.checking')}</p>}
        {local === 'unknown' && (
          <div className="shared-warning">
            <p role="alert">{tt('shared.unknown')}</p>
            <button type="button" className="btn subtle" onClick={checkAgain}>
              {tt('shared.retry')}
            </button>
          </div>
        )}
        {existing && (
          <div className="shared-warning">
            <p>{tt('shared.replaces', title)}</p>
            <button
              type="button"
              className="backup-link"
              disabled={busy}
              onClick={() => void backup()}
            >
              {tt('shared.backup', title)}
            </button>
          </div>
        )}
        <button
          type="button"
          className="btn primary"
          disabled={!checked || busy}
          onClick={() => void copy(true)}
        >
          {tt('shared.open')}
        </button>
        <button
          type="button"
          className="btn subtle"
          disabled={busy}
          onClick={() => void copy(false)}
        >
          {tt('shared.file')}
        </button>
        <p role="status">{notice && tt(notice)}</p>
        <p>{tt('shared.file-hint')}</p>
        <time dateTime={shared.expiresAt}>{tt('shared.until', date(shared.expiresAt))}</time>
      </aside>
      <SongSummary content={shared.content} tt={tt} />
    </div>
  );
}
