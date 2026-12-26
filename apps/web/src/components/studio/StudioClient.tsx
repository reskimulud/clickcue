'use client';

import { useEffect, useMemo, useState } from 'react';
import { buildTimeline } from '@/lib/timeline';
import { getLocale, setLocale, t, type Locale } from '@/lib/i18n';
import { useEditor } from './hooks/useEditor';
import StudioHeader from './StudioHeader';
import ProjectBar from './editor/ProjectBar';
import Arrangement from './editor/Arrangement';
import Inspector from './inspector/Inspector';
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
  const { project, refFiles, updateSong } = state;
  const { song } = project;
  const [locale, setLocaleState] = useState(getLocale);
  const tt = (key: string, ...args: unknown[]) => t(key, locale, ...args);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const setAppLocale = (next: Locale) => {
    setLocaleState(next);
    setLocale(next);
  };
  const editor = useEditor();
  const { setSelection } = editor;
  const { notice, setNotice, notify } = useNotice();
  const messages = { tt, notify };
  const timeline = useMemo(() => buildTimeline(song), [song]);
  const mixer = useMixer(state);
  const cues = useCues(state, messages, setSelection);
  const playback = usePlayback(state, timeline, mixer.mix, messages, cues.stopPreview);
  const actions = useSections(state, tt, setSelection, playback);
  const tracks = useReferences(state, messages, setSelection, playback, mixer);
  const files = useProjectFiles(state, locale, messages, () => {
    playback.resetPlayback();
    mixer.resetMute();
    setSelection(null);
  });

  return (
    <main className="studio">
      <StudioHeader
        mode={playback.mode}
        setMode={playback.changeMode}
        locale={locale}
        setAppLocale={setAppLocale}
        tt={tt}
      />
      {notice ? (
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

      {playback.mode === 'editor' ? (
        <div className="editor">
          <ProjectBar
            song={song}
            updateSong={updateSong}
            files={files}
            rendering={cues.rendering}
            totalDuration={timeline.duration}
            tt={tt}
          />
          <div className="editor-workspace">
            <Arrangement
              song={song}
              timeline={timeline}
              editor={editor}
              playback={playback}
              mixer={mixer}
              tracks={tracks}
              cues={cues}
              addSection={actions.addSection}
              tt={tt}
            />
            <Inspector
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
        </div>
      ) : (
        <LiveMode
          song={song}
          timeline={timeline}
          playback={playback}
          hasAudio={cues.hasAudio}
          refFiles={refFiles}
          tt={tt}
        />
      )}
    </main>
  );
}
