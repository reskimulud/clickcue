import type { Section } from '@/lib/types';
import type { Translate, SetSelection } from '../types';
import { UiIcon } from '../StudioIcons';
import type { Playback } from '../hooks/usePlayback';
import type { Sections } from '../hooks/useSections';
import { useSectionOrder } from '../hooks/useSectionOrder';

export default function SectionOrder({
  sections,
  selectedSection,
  actions,
  setSelection,
  playback,
  tt,
}: {
  sections: Section[];
  selectedSection: Section | undefined;
  actions: Sections;
  setSelection: SetSelection;
  playback: Playback;
  tt: Translate;
}) {
  const { orderOpen, setOrderOpen, duplicateSectionById, reorderSection } = actions;
  const { dragSectionId, sectionListRef, sectionItemRefs, handleSectionDragStart } =
    useSectionOrder(selectedSection?.id, orderOpen, playback, reorderSection);
  return (
    <div className={`inspector-card arrange-sections-card${orderOpen ? ' open' : ''}`}>
      <button
        type="button"
        className="arrange-toggle"
        aria-expanded={orderOpen}
        aria-controls={orderOpen ? 'arrange-section-list' : undefined}
        onClick={() => setOrderOpen(!orderOpen)}
      >
        <h2>{tt('inspector.section-order')}</h2>
        <UiIcon name="chevron" size={16} />
      </button>
      {orderOpen ? (
        <ul
          id="arrange-section-list"
          className="arrange-section-list"
          ref={sectionListRef}
          aria-label={tt('inspector.section-order')}
        >
          {!sections.length && <li className="hint">{tt('live.no-section')}</li>}
          {sections.map((section, index) => {
            const active = section.id === selectedSection?.id;
            const name = section.name || tt('notify.section-empty-name');
            return (
              <li
                key={section.id}
                data-section-id={section.id}
                ref={(el) => {
                  sectionItemRefs.current[section.id] = el;
                }}
                className={`section-order-item${active ? ' active' : ''}${
                  dragSectionId === section.id ? ' dragging' : ''
                }`}
              >
                <button
                  type="button"
                  className="section-drag-handle"
                  aria-label={tt('inspector.drag-section')}
                  title={tt('inspector.drag-section')}
                  data-history-drag
                  onPointerDown={(event) => handleSectionDragStart(event, section.id)}
                >
                  <UiIcon name="grip" size={16} />
                </button>
                <span className="order-number" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  className="section-order-name"
                  title={name}
                  aria-current={active ? 'true' : undefined}
                  onClick={() => setSelection({ kind: 'section', id: section.id })}
                >
                  {name}
                </button>
                <button
                  type="button"
                  className="section-copy-btn"
                  aria-label={`${tt('inspector.copy-section')}: ${name}`}
                  title={tt('inspector.copy-section')}
                  onClick={() => duplicateSectionById(section.id)}
                >
                  <UiIcon name="copy" size={15} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
