import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import LanguageToggle from '@/components/LanguageToggle';
import { downloadBytes, slugify } from '@/components/studio/files';
import { buildMcue, MCUE_EXTENSION } from '@/lib/mcue';
import { sharedApi, SyncError, type Failure } from '../cloudApi';
import { copyShared, readShared } from '../sharing';
import type { Loaded } from '../songContent';
import { cachedAudio, savedSong, saveSong } from '../studioStorage';
import SongSummary from './SongSummary';
import { useText } from './useText';

type Shared = Awaited<ReturnType<typeof readShared>>;
type Problem = Exclude<Failure, 'signed-out'>;

function problem(error: unknown): Problem {
  if (!(error instanceof SyncError)) return 'rejected';
  return error.reason === 'signed-out' ? 'waiting' : error.reason;
}

function saveFile({ project, audio }: Loaded) {
  const name = `${slugify(project.song.title)}${MCUE_EXTENSION}`;
  downloadBytes(buildMcue(project, audio), name, 'application/zip');
}

function watchCode(changed: () => void) {
  window.addEventListener('hashchange', changed);
  return () => window.removeEventListener('hashchange', changed);
}

/** The page behind a link. Opening it changes nothing on the device. */
export default function SharedSong() {
  const { locale, changeLocale, tt } = useText();
  const code = useSyncExternalStore(
    watchCode,
    () => window.location.hash.slice(1),
    () => '',
  );
  const [tries, setTries] = useState(0);
  return (
    <main className="shared-page">
      <header>
        <a href="/">{tt('shared.home')}</a>
        <LanguageToggle locale={locale} onChange={changeLocale} label={tt('shared.language')} />
      </header>
      <Version key={`${tries}:${code}`} code={code} retry={() => setTries(tries + 1)} />
    </main>
  );
}

function Version({ code, retry }: { code: string; retry: () => void }) {
  const { tt, date } = useText();
  const api = useMemo(() => sharedApi(code), [code]);
  const [shared, setShared] = useState<Shared>();
  /** The song that a copy would replace, once this device answered. */
  const [local, setLocal] = useState<{ title?: string } | 'unknown'>();
  const [checks, setChecks] = useState(0);
  const [failure, setFailure] = useState<Problem>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let open = true;
    void readShared(api).then(
      (next) => open && setShared(next),
      (error: unknown) => open && setFailure(problem(error)),
    );
    return () => {
      open = false;
    };
  }, [api]);
  useEffect(() => {
    let open = true;
    void savedSong().then(
      (song) => open && setLocal({ title: song?.project.song.title }),
      () => open && setLocal('unknown'),
    );
    return () => {
      open = false;
    };
  }, [checks]);

  async function copy(deliver: (song: Loaded) => void | Promise<void>) {
    if (busy) return;
    setBusy(true);
    setMessage(tt('shared.saving'));
    try {
      const cached = (key: string) => cachedAudio(key).catch(() => undefined);
      await deliver(await copyShared(api, shared!.content, cached));
      setMessage('');
    } catch (error) {
      const reason = problem(error);
      // The link ended while this page was open.
      if (reason === 'removed') setFailure(reason);
      setMessage(tt(`shared.${reason}`));
    }
    setBusy(false);
  }
  async function backUp() {
    // Read it again, because Studio can be open in another tab.
    try {
      const song = await savedSong();
      if (song) saveFile(song);
    } catch {
      setLocal('unknown');
    }
  }
  async function open(song: Loaded) {
    await saveSong(song);
    window.location.assign('/studio');
  }

  if (failure)
    return (
      <div role="alert">
        <p>{tt(`shared.${failure}`)}</p>
        {failure === 'waiting' && (
          <button type="button" className="primary" onClick={retry}>
            {tt('shared.retry')}
          </button>
        )}
      </div>
    );
  if (!shared) return <p role="status">{tt('shared.loading')}</p>;
  const existing = local === 'unknown' ? undefined : local?.title;
  return (
    <>
      <p className="eyebrow">{tt('shared.eyebrow')}</p>
      <h1>{shared.content.song.title}</h1>
      <p>{tt('shared.read-only')}</p>
      {local === 'unknown' && (
        <div className="shared-warning">
          <p role="alert">{tt('shared.unknown')}</p>
          <button type="button" onClick={() => setChecks(checks + 1)}>
            {tt('shared.retry')}
          </button>
        </div>
      )}
      {existing !== undefined && (
        <div className="shared-warning">
          <p>{tt('shared.replaces', existing)}</p>
          <button type="button" onClick={() => void backUp()}>
            {tt('shared.backup', existing)}
          </button>
        </div>
      )}
      <div className="share-row" aria-busy={busy}>
        <button
          type="button"
          className="primary"
          disabled={!local || local === 'unknown'}
          onClick={() => void copy(open)}
        >
          {tt('shared.open')}
        </button>
        <button type="button" onClick={() => void copy(saveFile)}>
          {tt('shared.file')}
        </button>
      </div>
      <p role="status">{message}</p>
      <p>{tt('shared.file-hint')}</p>
      <SongSummary content={shared.content} tt={tt} />
      <p>{tt('shared.until', date(shared.expiresAt))}</p>
    </>
  );
}
