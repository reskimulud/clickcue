'use client';

import { useEffect, useMemo, useRef } from 'react';
import { buildTimeline } from '@/lib/timeline';
import { t } from '@/lib/i18n';
import { useLocale } from '@/components/hooks/useLocale';
import { useHistoryControls } from './hooks/useHistoryControls';
import { useCueClipboard } from './hooks/useCueClipboard';
import { useEditor } from './hooks/useEditor';
import PlaybackNotice from './PlaybackNotice';
import AccountControls, { type StudioEntries } from './account/AccountControls';
import { useProject, type StudioProject } from './hooks/useProject';
import { useProjectFiles } from './hooks/useProjectFiles';
import { useMixer } from './hooks/useMixer';
import { useCues } from './hooks/useCues';
import { usePlayback } from './hooks/usePlayback';
import { useSections } from './hooks/useSections';
import { useReferences } from './hooks/useReferences';
import { useNotice } from './hooks/useNotice';
import { useStudioLayout, isResponsiveLayout } from './hooks/useStudioLayout';
import StudioWorkspace from './StudioWorkspace';

export default function StudioClient() {
  const state = useProject();
  if (!state)
    return (
      <main className="studio-loading">
        <p>{t('studio.loading', 'en')}</p>
      </main>
    );
  return <Studio state={state} />;
}

function Studio({ state }: { state: StudioProject }) {
  const { project } = state;
  const { song } = project;
  const { locale, changeLocale } = useLocale();
  const tt = (key: string, ...args: unknown[]) => t(key, locale, ...args);
  const layout = useStudioLayout();
  const compactChrome = isResponsiveLayout(layout.kind);
  const editor = useEditor(state.history, layout.kind);
  const { setSelection } = editor;
  const { notice, setNotice, notify } = useNotice();
  const messages = { tt, notify };
  const timeline = useMemo(() => buildTimeline(song), [song]);
  const mixer = useMixer(state);
  const cues = useCues(state, messages, setSelection);
  const playback = usePlayback(state, timeline, mixer.mix, messages, cues.stopPreview);
  const commands = useCueClipboard(state, timeline, playback, cues, messages);
  const controls = useHistoryControls(state, playback, cues.stopPreview, mixer.clearReferenceMix);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const vv = window.visualViewport;
    const update = () => {
      const el = root.current;
      if (!el || !vv) return;
      el.style.setProperty('--studio-vv-height', `${vv.height}px`);
      el.style.setProperty('--studio-vv-top', `${vv.offsetTop}px`);
    };
    if (!vv) return;
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);

  const actions = useSections(state, tt, setSelection, playback);
  const tracks = useReferences(state, messages, setSelection, playback, mixer);
  const files = useProjectFiles(state, locale, messages, () => {
    playback.resetPlayback();
    mixer.resetMix();
    commands.reset();
    setSelection(null);
  });

  const { mcueInputRef } = files;

  function workspace(entries: StudioEntries) {
    return (
      <StudioWorkspace
        state={state}
        song={song}
        timeline={timeline}
        controls={controls}
        layout={layout}
        compactChrome={compactChrome}
        locale={locale}
        changeLocale={changeLocale}
        tt={tt}
        editor={editor}
        playback={playback}
        commands={commands}
        cues={cues}
        mixer={mixer}
        tracks={tracks}
        files={files}
        actions={actions}
        entries={entries}
      />
    );
  }
  return (
    <main className="studio" data-layout={layout.kind} ref={root}>
      <input
        ref={mcueInputRef}
        type="file"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void files.openMcueFile(file);
        }}
      />
      {process.env.CLICKCUE_ACCOUNTS === 'on' ? (
        <AccountControls
          tt={tt}
          state={state}
          changeLocale={changeLocale}
          notify={notify}
          backup={() => files.saveMcue()}
          openCloud={
            playback.mode === 'editor' && !playback.playing
              ? (next) => files.openCloud(next)
              : undefined
          }
          locale={locale}
          duration={timeline.duration}
          compact={compactChrome}
        >
          {workspace}
        </AccountControls>
      ) : (
        workspace({})
      )}
      {playback.failure ? (
        <PlaybackNotice playback={playback} song={song} tt={tt} failure={playback.failure} />
      ) : notice ? (
        <div className={`notice ${notice.kind}`} role="status" aria-live="polite">
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label={tt('aria.close-notification')}
          >
            ×
          </button>
        </div>
      ) : null}
    </main>
  );
}
