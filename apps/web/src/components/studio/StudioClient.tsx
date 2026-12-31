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
import StudioHeader, { SongTitle } from './StudioHeader';
import EditorCommands from './editor/EditorCommands';
import Transport from './editor/Transport';
import Arrangement from './editor/Arrangement';
import Inspector from './inspector/Inspector';
import type { FixTarget } from './live/LiveWarnings';
import LiveMode from './live/LiveMode';
import { useProject, type StudioProject } from './hooks/useProject';
import { useProjectFiles } from './hooks/useProjectFiles';
import { useMixer } from './hooks/useMixer';
import { useCues } from './hooks/useCues';
import { usePlayback } from './hooks/usePlayback';
import { useSections } from './hooks/useSections';
import { useReferences } from './hooks/useReferences';
import { useNotice } from './hooks/useNotice';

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
  const editor = useEditor(state.history);
  const { setSelection } = editor;
  const { notice, setNotice, notify } = useNotice();
  const messages = { tt, notify };
  const timeline = useMemo(() => buildTimeline(song), [song]);
  const mixer = useMixer(state);
  const cues = useCues(state, messages, setSelection);
  const playback = usePlayback(state, timeline, mixer.mix, messages, cues.stopPreview);
  const commands = useCueClipboard(state, timeline, playback, cues, messages);
  const controls = useHistoryControls(state, playback, cues.stopPreview, mixer.clearReferenceMix);
  const pendingFocus = useRef<string | null>(null);
  const fix: FixTarget = (selection) => {
    if (selection) {
      editor.setInspectorOpen(true);
      setSelection(selection);
    }
    if (selection?.kind === 'cue') pendingFocus.current = '[data-cue-generate]:enabled';
    else if (selection?.kind === 'reference')
      pendingFocus.current = '.ref-file-actions button:enabled';
    else
      pendingFocus.current = mixer.mix.muted.click
        ? '.track-head-click .mute-btn'
        : '.track-head-click .track-gain';
    playback.changeMode('editor');
  };
  useEffect(() => {
    if (playback.mode !== 'editor' || !pendingFocus.current) return;
    const control =
      document.querySelector<HTMLElement>(pendingFocus.current) ??
      document.querySelector<HTMLElement>('.inspector textarea');
    pendingFocus.current = null;
    control?.focus();
    control?.scrollIntoView({ block: 'center' });
  }, [playback.mode]);
  const actions = useSections(state, tt, setSelection, playback);
  const tracks = useReferences(state, messages, setSelection, playback, mixer);
  const files = useProjectFiles(state, locale, messages, () => {
    playback.resetPlayback();
    mixer.resetMix();
    commands.reset();
    setSelection(null);
  });

  function workspace({ avatar, title, library, liveStatus }: StudioEntries) {
    const header = (
      <StudioHeader
        avatar={avatar}
        mode={playback.mode}
        setMode={playback.changeMode}
        locale={locale}
        setAppLocale={changeLocale}
        tt={tt}
      >
        {playback.mode === 'editor'
          ? (title ?? <SongTitle state={state} duration={timeline.duration} />)
          : liveStatus}
      </StudioHeader>
    );
    return (
      <>
        {playback.mode === 'editor' ? (
          <EditorCommands
            cues={cues}
            state={state}
            timeline={timeline}
            commands={commands}
            controls={controls}
            actions={actions}
            playback={playback}
            addCue={() =>
              cues.addCueAtPlayhead(timeline, playback.playhead, playback.rehearsal.snap)
            }
            tt={tt}
          >
            {header}
            <Transport
              {...{ song, playback, cues, timeline, editor, commands, files, library, tt }}
            />
            <div className="editor-workspace" data-inspector={editor.inspectorOpen}>
              <Arrangement
                commands={commands}
                song={song}
                timeline={timeline}
                editor={editor}
                playback={playback}
                mixer={mixer}
                tracks={tracks}
                cues={cues}
                tt={tt}
              />
              <Inspector
                commands={commands}
                song={song}
                timeline={timeline}
                editor={editor}
                actions={actions}
                tracks={tracks}
                cues={cues}
                playback={playback}
                setReferenceGain={mixer.setReferenceGain}
                tt={tt}
              />
            </div>
          </EditorCommands>
        ) : (
          <>
            {header}
            <LiveMode
              mixer={mixer}
              song={song}
              timeline={timeline}
              playback={playback}
              hasAudio={cues.hasAudio}
              state={state}
              fix={fix}
              tt={tt}
            />
          </>
        )}
      </>
    );
  }
  return (
    <main className="studio">
      {process.env.CLICKCUE_ACCOUNTS === 'on' ? (
        <AccountControls
          tt={tt}
          state={state}
          changeLocale={changeLocale}
          notify={notify}
          backup={files.saveMcue}
          openCloud={playback.mode === 'editor' && !playback.playing ? files.openCloud : undefined}
          locale={locale}
          duration={timeline.duration}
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
