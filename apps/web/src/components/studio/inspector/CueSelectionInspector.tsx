import type { Section } from '@/lib/types';
import type { CueCommands } from '../hooks/useCueClipboard';
import type { Translate } from '../types';
import { CueActions } from '../editor/CueSelectionToolbar';

export default function CueSelectionInspector({
  commands,
  sections,
  tt,
}: {
  commands: CueCommands;
  sections: Section[];
  tt: Translate;
}) {
  const { group, ready } = commands;
  const ids = new Set(group.map((cue) => cue.sectionId));
  const names = sections
    .filter((section) => ids.has(section.id))
    .map((section) => section.name || tt('inspector.section'));
  return (
    <div className="cue-group-info" data-cue-actions>
      <span className="eyebrow">{tt('cueEdit.group')}</span>
      <h2>{tt('cueEdit.count', group.length)}</h2>
      <p>{names.join(' → ')}</p>
      <span className="pill">{tt('cueEdit.ready', group.filter(ready).length, group.length)}</span>
      <CueActions commands={commands} tt={tt} compact />
    </div>
  );
}
