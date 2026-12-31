import { useEffect, useRef } from 'react';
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
import type { Cues } from '../hooks/useCues';
import type { Playback } from '../hooks/usePlayback';
import type { Sections } from '../hooks/useSections';
import type { References } from '../hooks/useReferences';
import type { StudioLayoutKind } from '../hooks/useStudioLayout';
import { usePanelEscape } from '../hooks/usePanelEscape';
import InspectorHeader from './InspectorHeader';

export default function Inspector({
  commands,
  song,
  timeline,
  editor,
  actions,
  tracks,
  cues,
  playback,
  layout = 'wide',
  expanded = false,
  tt,
  onExpandedChange,
  onClose,
}: {
  commands: CueCommands;
  song: Song;
  timeline: Timeline;
  editor: EditorState;
  actions: Sections;
  tracks: References;
  cues: Cues;
  playback: Playback;
  layout?: StudioLayoutKind;
  expanded?: boolean;
  tt: Translate;
  onExpandedChange?: (value: boolean) => void;
  onClose?: () => void;
}) {
  const { selection, setSelection } = editor;
  const { sections, references } = song;
  const selectedSection =
    selection?.kind === 'section' ? sections.find((s) => s.id === selection.id) : undefined;
  const selectedCue =
    selection?.kind === 'cue' ? song.cues.find((c) => c.id === selection.id) : undefined;
  const responsive = layout !== 'wide';
  const ref = useRef<HTMLElement>(null);
  usePanelEscape(responsive && !!onClose, playback.playing, () => onClose?.());
  useEffect(() => {
    const panel = ref.current;
    if (!responsive || !panel) return;
    function onFocus(event: FocusEvent) {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (!target.matches('input,textarea,select,[contenteditable="true"]')) return;
      requestAnimationFrame(() => target.scrollIntoView({ block: 'center' }));
    }
    panel.addEventListener('focusin', onFocus);
    return () => panel.removeEventListener('focusin', onFocus);
  }, [responsive]);

  const order = (
    <SectionOrder
      sections={sections}
      selectedSection={selectedSection}
      actions={actions}
      setSelection={setSelection}
      playback={playback}
      tt={tt}
    />
  );
  const card = (
    <div className={selectedSection ? 'inspector-card section-detail-card' : 'inspector-card'}>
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
  );

  if (!responsive) {
    return (
      <section id="inspector" className="panel inspector" aria-label={tt('aria.project-inspector')}>
        {order}
        {card}
      </section>
    );
  }
  const variant = layout === 'compact' ? 'drawer' : expanded ? 'expanded' : 'medium';
  return (
    <section
      id="inspector"
      ref={ref}
      className={`panel inspector studio-panel inspector-${variant}`}
      aria-label={tt('aria.project-inspector')}
    >
      <InspectorHeader
        tt={tt}
        expanded={expanded}
        drawer={layout === 'compact'}
        singleCue={!!selectedCue && commands.group.length <= 1}
        playing={playback.playing}
        onExpand={() => onExpandedChange?.(true)}
        onCollapse={() => onExpandedChange?.(false)}
        onStop={playback.stopPlayback}
        onClose={() => onClose?.()}
      />
      <div className="inspector-scroll">
        {order}
        {card}
      </div>
    </section>
  );
}
