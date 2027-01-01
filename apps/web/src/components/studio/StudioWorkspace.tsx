import type { Locale } from '@/lib/i18n';
import type { Song } from '@/lib/types';
import type { Timeline } from '@/lib/timeline';
import type { Translate } from './types';
import type { StudioProject } from './hooks/useProject';
import type { ProjectFiles } from './hooks/useProjectFiles';
import type { Mixer } from './hooks/useMixer';
import type { Cues } from './hooks/useCues';
import type { Playback } from './hooks/usePlayback';
import type { Sections } from './hooks/useSections';
import type { References } from './hooks/useReferences';
import type { EditorState } from './hooks/useEditor';
import type { CueCommands } from './hooks/useCueClipboard';
import type { HistoryControls } from './hooks/useHistoryControls';
import type { StudioLayout } from './hooks/useStudioLayout';
import { useStudioPanels } from './hooks/useStudioPanels';
import { useFixTarget } from './hooks/useFixTarget';
import type { StudioEntries } from './account/AccountControls';
import StudioHeader, { SongTitle } from './StudioHeader';
import CompactHeader, { CompactTitleButton } from './editor/CompactHeader';
import CompactTransport from './editor/CompactTransport';
import Transport from './editor/Transport';
import EditorCommands from './editor/EditorCommands';
import Arrangement from './editor/Arrangement';
import Inspector from './inspector/Inspector';
import LiveMode from './live/LiveMode';
import ResponsiveActions from './editor/ResponsiveActions';
import ProjectSheet from './editor/ProjectSheet';
import AddSheet from './editor/AddSheet';
import MixerPanel from './editor/MixerPanel';
import ToolsPanel from './editor/ToolsPanel';

type Props = {
  state: StudioProject;
  song: Song;
  timeline: Timeline;
  controls: HistoryControls;
  layout: StudioLayout;
  compactChrome: boolean;
  locale: Locale;
  changeLocale: (locale: Locale) => void;
  tt: Translate;
  editor: EditorState;
  playback: Playback;
  commands: CueCommands;
  cues: Cues;
  mixer: Mixer;
  tracks: References;
  files: ProjectFiles;
  actions: Sections;
  entries: StudioEntries;
};

export default function StudioWorkspace({
  state,
  song,
  timeline,
  controls,
  layout,
  compactChrome,
  locale,
  changeLocale,
  tt,
  editor,
  playback,
  commands,
  cues,
  mixer,
  tracks,
  files,
  actions,
  entries,
}: Props) {
  const { avatar, title, library, liveStatus, syncBadge, project: projectEntry } = entries;
  const panels = useStudioPanels(editor);
  const {
    panel,
    setPanel,
    inspectorExpanded,
    setInspectorExpanded,
    clearOpener,
    closePanel,
    openPanel,
    toggleDesktopInspector,
    openProject,
  } = panels;
  const fix = useFixTarget({
    compactChrome,
    layoutKind: layout.kind,
    editor,
    mixer,
    playback,
    panel,
    setPanel,
  });

  const titleSlot =
    playback.mode === 'editor' ? (
      <CompactTitleButton title={song.title} tt={tt} onOpen={(trigger) => openProject(trigger)} />
    ) : (
      <span className="compact-title-static">{song.title || tt('sync.untitled')}</span>
    );
  const header = compactChrome ? (
    <CompactHeader
      layout={layout.kind}
      mode={playback.mode}
      setMode={playback.changeMode}
      locale={locale}
      tt={tt}
      title={titleSlot}
      syncBadge={syncBadge}
      avatar={avatar}
    />
  ) : (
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
          addCue={() => cues.addCueAtPlayhead(timeline, playback.playhead, playback.rehearsal.snap)}
          tt={tt}
        >
          <div className="studio-top" data-layout={layout.kind}>
            {header}
            {compactChrome ? (
              <CompactTransport
                layout={layout.kind}
                song={song}
                playback={playback}
                cues={cues}
                timeline={timeline}
                locale={locale}
                changeLocale={changeLocale}
                tt={tt}
              />
            ) : (
              <Transport
                song={song}
                playback={playback}
                cues={cues}
                timeline={timeline}
                editor={editor}
                commands={commands}
                files={files}
                library={library}
                tt={tt}
                onInspectorToggle={layout.kind === 'compact' ? toggleDesktopInspector : undefined}
              />
            )}
          </div>
          <div
            className={compactChrome ? 'editor-workspace responsive' : 'editor-workspace'}
            data-inspector={editor.inspectorOpen}
            data-layout={layout.kind}
            data-panel={panel ?? (editor.inspectorOpen ? 'inspector' : 'none')}
            data-expanded={editor.inspectorOpen && inspectorExpanded}
          >
            <Arrangement
              commands={commands}
              song={song}
              timeline={timeline}
              editor={editor}
              playback={playback}
              mixer={mixer}
              tracks={tracks}
              cues={cues}
              layout={layout.kind}
              tt={tt}
            />
            {(layout.kind === 'wide' || editor.inspectorOpen) && (
              <Inspector
                commands={commands}
                song={song}
                timeline={timeline}
                editor={editor}
                actions={actions}
                tracks={tracks}
                cues={cues}
                playback={playback}
                layout={layout.kind}
                expanded={inspectorExpanded}
                tt={tt}
                onExpandedChange={setInspectorExpanded}
                onClose={layout.kind !== 'wide' ? () => closePanel('inspector') : undefined}
              />
            )}
            {compactChrome && panel === 'mixer' && (
              <MixerPanel
                song={song}
                mixer={mixer}
                playback={playback}
                tt={tt}
                close={() => closePanel('mixer')}
              />
            )}
            {compactChrome && panel === 'tools' && (
              <ToolsPanel
                layout={layout.kind}
                song={song}
                timeline={timeline}
                editor={editor}
                playback={playback}
                cues={cues}
                commands={commands}
                tt={tt}
                close={() => closePanel('tools')}
              />
            )}
          </div>
          {compactChrome && (
            <ResponsiveActions
              layout={layout.kind}
              panel={panel}
              inspectorOpen={editor.inspectorOpen}
              hasSelection={!!editor.selection}
              commands={commands}
              tt={tt}
              onOpen={openPanel}
            />
          )}
          {compactChrome && panel === 'project' && (
            <ProjectSheet
              state={state}
              duration={timeline.duration}
              files={files}
              locked={cues.rendering !== null}
              project={projectEntry}
              tt={tt}
              close={() => {
                setPanel(null);
                clearOpener();
              }}
            />
          )}
          {compactChrome && panel === 'add' && (
            <AddSheet
              tracks={tracks}
              tt={tt}
              close={() => {
                setPanel(null);
                clearOpener();
              }}
            />
          )}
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
