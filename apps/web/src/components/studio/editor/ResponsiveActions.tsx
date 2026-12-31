import { MenuButton } from './EditorCommands';
import { CueActions } from './CueSelectionToolbar';
import { UiIcon } from '../StudioIcons';
import type { CueCommands } from '../hooks/useCueClipboard';
import type { StudioLayoutKind } from '../hooks/useStudioLayout';
import type { Translate } from '../types';

export type ResponsivePanel = 'add' | 'mixer' | 'tools' | 'project';
export type ResponsiveAction = Exclude<ResponsivePanel, 'project'> | 'inspector';

export default function ResponsiveActions({
  layout,
  panel,
  inspectorOpen,
  hasSelection,
  commands,
  tt,
  onOpen,
}: {
  layout: StudioLayoutKind;
  panel: ResponsivePanel | null;
  inspectorOpen: boolean;
  hasSelection: boolean;
  commands: CueCommands;
  tt: Translate;
  onOpen: (panel: ResponsiveAction, opener: HTMLButtonElement) => void;
}) {
  const selecting = commands.selecting;
  const group = commands.selected.size > 1;
  const contextual = selecting || group;
  const selectedCount = commands.selected.size;

  if (contextual) {
    return (
      <div
        className="responsive-actions selection-mode"
        data-layout={layout}
        role="group"
        aria-label={tt('cueEdit.group')}
      >
        <div className="selection-status">
          <span className="selection-count" role="status">
            {tt('cueEdit.count', selectedCount)}
          </span>
          <button
            type="button"
            className="btn subtle small selection-inspector"
            aria-label={tt('inspector.title')}
            title={tt('inspector.title')}
            aria-pressed={inspectorOpen}
            onClick={(event) => onOpen('inspector', event.currentTarget)}
          >
            <UiIcon name="inspector" size={18} />
          </button>
          <button
            type="button"
            className="btn subtle small"
            disabled={!selectedCount}
            onClick={() => commands.run('clear')}
          >
            {tt('cueEdit.clear')}
          </button>
          <button
            type="button"
            className="btn subtle small"
            disabled={!selecting}
            onClick={commands.exitSelection}
          >
            {tt('cueEdit.done')}
          </button>
        </div>
        <div className="action-bar selection-bar">
          <CueActions tt={tt} compact labelled />
          <MenuButton menu="more" ariaLabel={`${tt('cueEdit.group')}: ${tt('commands.more')}`} />
        </div>
      </div>
    );
  }

  function item(
    key: ResponsiveAction,
    label: string,
    icon: 'plus' | 'sliders' | 'inspector' | 'tools',
  ) {
    const active = key === 'inspector' ? inspectorOpen : panel === key;
    const marked = key === 'inspector' && hasSelection;
    return (
      <button
        key={key}
        type="button"
        className={`action-item${active ? ' active' : ''}${marked ? ' has-selection' : ''}`}
        data-panel-action={key}
        aria-pressed={active}
        aria-controls={key === 'inspector' && inspectorOpen ? 'inspector' : undefined}
        title={label}
        onClick={(event) => onOpen(key, event.currentTarget)}
      >
        <UiIcon name={icon} size={20} />
        <span>{label}</span>
        {marked && <span className="action-marker" aria-hidden="true" />}
      </button>
    );
  }

  return (
    <div className="responsive-actions" data-layout={layout}>
      <div className="action-bar">
        {item('add', tt('studio.add'), 'plus')}
        {item('mixer', tt('studio.mixer'), 'sliders')}
        {item('inspector', tt('inspector.title'), 'inspector')}
        {item('tools', tt('studio.tools'), 'tools')}
      </div>
    </div>
  );
}
