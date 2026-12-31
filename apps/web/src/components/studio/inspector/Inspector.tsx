import type { Song } from '@/lib/types';
import type { Timeline } from '@/lib/timeline';
import type { Translate } from '../types';
import type { EditorState } from '../hooks/useEditor';
import InfoTooltip from '../InfoTooltip';
import type { CueCommands } from '../hooks/useCueClipboard';
import CueSelectionInspector from './CueSelectionInspector';
import CueInspector from './CueInspector';
import SectionInspector from './SectionInspector';
import SectionOrder from './SectionOrder';
import ReferenceInspector from './ReferenceInspector';
import type { Mixer } from '../hooks/useMixer';
import type { Cues } from '../hooks/useCues';
import type { Playback } from '../hooks/usePlayback';
import type { Sections } from '../hooks/useSections';
import type { References } from '../hooks/useReferences';

export default function Inspector({
  commands,
  song,
  timeline,
  editor,
  actions,
  tracks,
  cues,
  playback,
  setReferenceGain,
  tt,
}: {
  commands: CueCommands;
  song: Song;
  timeline: Timeline;
  editor: EditorState;
  actions: Sections;
  tracks: References;
  cues: Cues;
  playback: Playback;
  setReferenceGain: Mixer['setReferenceGain'];
  tt: Translate;
}) {
  const { selection, setSelection } = editor;
  const { sections, references } = song;
  const selectedSection =
    selection?.kind === 'section' ? sections.find((s) => s.id === selection.id) : undefined;
  const selectedCue =
    selection?.kind === 'cue' ? song.cues.find((c) => c.id === selection.id) : undefined;

  return (
    <section id="inspector" className="panel inspector" aria-label={tt('aria.project-inspector')}>
      {selectedSection ? (
        <SectionOrder
          sections={sections}
          selectedSection={selectedSection}
          actions={actions}
          setSelection={setSelection}
          playback={playback}
          tt={tt}
        />
      ) : null}
      <div
        className={`inspector-card${selectedSection ? ` section-detail-card${actions.openSectionCard === 'detail' ? ' open' : ''}` : ''}`}
      >
        {commands.group.length > 1 ? (
          <CueSelectionInspector commands={commands} sections={sections} tt={tt} />
        ) : selectedCue ? (
          <CueInspector
            broken={playback.checks.result.report?.brokenCues.includes(selectedCue.id) ?? false}
            selectedCue={selectedCue}
            sections={sections}
            cues={cues}
            tt={tt}
          />
        ) : selectedSection ? (
          <SectionInspector
            selectedSection={selectedSection}
            sections={sections}
            timeline={timeline}
            actions={actions}
            tt={tt}
          />
        ) : selection?.kind === 'reference' ? (
          <ReferenceInspector
            selectedRef={references.find((r) => r.sha256 === selection.id)}
            tracks={tracks}
            setReferenceGain={setReferenceGain}
            tt={tt}
          />
        ) : (
          <>
            <div className="inspector-title">
              <div>
                <span className="eyebrow">{tt('inspector.title')}</span>
                <h2>{tt('inspector.choose-item')}</h2>
              </div>
            </div>
            <p className="hint inspector-empty-hint">
              {tt('inspector.choose-item-body')}
              <InfoTooltip text={tt('tooltip.inspector')} label={tt('tooltip.info')} />
            </p>
          </>
        )}
      </div>
    </section>
  );
}
