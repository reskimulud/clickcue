import StudioSheet from '../StudioSheet';
import { useCommands } from './EditorCommands';
import type { References } from '../hooks/useReferences';
import type { Translate } from '../types';

export default function AddSheet({
  tracks,
  tt,
  close,
}: {
  tracks: References;
  tt: Translate;
  close: () => void;
}) {
  const { run, enabled } = useCommands();
  const { refBusy, chooseReferenceFile } = tracks;

  function add(action: () => void) {
    close();
    action();
  }
  return (
    <StudioSheet title={tt('studio.add')} tt={tt} close={close} className="add-sheet">
      <div className="sheet-action-list">
        <button
          type="button"
          className="btn subtle sheet-action"
          aria-label={tt('transport.add-section')}
          aria-describedby="add-section-hint"
          onClick={() => add(() => run('addSection'))}
          disabled={!enabled('addSection')}
        >
          <strong>{tt('transport.add-section')}</strong>
          <span id="add-section-hint">{tt('studio.add-section-body')}</span>
        </button>
        <button
          type="button"
          className="btn subtle sheet-action"
          aria-label={tt('transport.add-cue')}
          aria-describedby="add-cue-hint"
          onClick={() => add(() => run('addCue'))}
          disabled={!enabled('addCue')}
        >
          <strong>{tt('transport.add-cue')}</strong>
          <span id="add-cue-hint">{tt('studio.add-cue-body')}</span>
        </button>
        <button
          type="button"
          className="btn subtle sheet-action"
          aria-label={tt('arrange.add-reference')}
          aria-describedby="add-reference-hint"
          onClick={() => add(() => void chooseReferenceFile())}
          disabled={refBusy}
        >
          <strong>{tt('arrange.add-reference')}</strong>
          <span id="add-reference-hint">{tt('studio.add-reference-body')}</span>
        </button>
      </div>
    </StudioSheet>
  );
}
