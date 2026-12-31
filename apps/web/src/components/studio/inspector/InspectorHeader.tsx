import type { Translate } from '../types';
import { MenuButton } from '../editor/EditorCommands';

export default function InspectorHeader({
  tt,
  expanded,
  drawer,
  singleCue,
  playing,
  onExpand,
  onCollapse,
  onStop,
  onClose,
}: {
  tt: Translate;
  expanded: boolean;
  drawer: boolean;
  singleCue: boolean;
  playing: boolean;
  onExpand: () => void;
  onCollapse: () => void;
  onStop: () => void;
  onClose: () => void;
}) {
  return (
    <header className="studio-panel-head inspector-head">
      <div className="inspector-heading">
        <h2>{tt('inspector.title')}</h2>
        {singleCue && <MenuButton menu="cue" />}
      </div>
      <div className="studio-panel-actions">
        {playing && expanded && (
          <button type="button" className="btn primary small" onClick={onStop}>
            {tt('transport.stop')}
          </button>
        )}
        {!drawer &&
          (expanded ? (
            <button type="button" className="btn subtle small" onClick={onCollapse}>
              {tt('inspector.collapse')}
            </button>
          ) : (
            <button type="button" className="btn subtle small" onClick={onExpand}>
              {tt('inspector.expand')}
            </button>
          ))}
        <button type="button" className="btn subtle small panel-close" onClick={onClose}>
          {tt('commands.close')}
        </button>
      </div>
    </header>
  );
}
