import type { Section } from '@/lib/types';
import type { Translate, SetSelection, SectionCard, SetSectionCard } from '../types';
import { UiIcon } from '../icons';
import type { Playback } from '../hooks/usePlayback';
import type { Sections } from '../hooks/useSections';
import { useSectionOrder } from '../hooks/useSectionOrder';

export default function SectionOrder({
  sections,
  selectedSection,
  openSectionCard,
  setOpenSectionCard,
  duplicateSectionById,
  setSelection,
  playback,
  reorderSection,
  tt,
}: {
  sections: Section[];
  selectedSection: Section;
  openSectionCard: SectionCard;
  setOpenSectionCard: SetSectionCard;
  duplicateSectionById: Sections['duplicateSectionById'];
  setSelection: SetSelection;
  playback: Playback;
  reorderSection: Sections['reorderSection'];
  tt: Translate;
}) {
  const { dragSectionId, sectionListRef, sectionItemRefs, handleSectionDragStart } =
    useSectionOrder(selectedSection.id, openSectionCard === 'order', playback, reorderSection);
  return (
    <div
      className={`inspector-card arrange-sections-card${openSectionCard === 'order' ? ' open' : ''}`}
    >
      <button
        type="button"
        className="arrange-toggle"
        aria-expanded={openSectionCard === 'order'}
        aria-controls="arrange-section-list"
        onClick={() => setOpenSectionCard((open) => (open === 'order' ? null : 'order'))}
      >
        <h2>{tt('inspector.section-order')}</h2>
        <UiIcon name="chevron" size={16} />
      </button>
      {openSectionCard === 'order' ? (
        <ul
          id="arrange-section-list"
          className="arrange-section-list"
          ref={sectionListRef}
          aria-label={tt('inspector.section-order')}
        >
          {sections.map((section) => {
            const active = section.id === selectedSection.id;
            const name = section.name || tt('notify.section-empty-name');
            return (
              <li
                key={section.id}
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
                  onPointerDown={(event) => handleSectionDragStart(event, section.id)}
                >
                  <UiIcon name="grip" size={16} />
                </button>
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
