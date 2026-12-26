import type { Section } from '@/lib/types';
import { formatTime, type Timeline } from '@/lib/timeline';
import type { Translate, SectionCard, SetSectionCard } from '../types';
import { UiIcon } from '../icons';
import type { Sections } from '../hooks/useSections';
import SectionSettings from './SectionSettings';

export default function SectionInspector({
  selectedSection,
  sections,
  timeline,
  actions,
  openSectionCard,
  setOpenSectionCard,
  tt,
}: {
  selectedSection: Section;
  sections: Section[];
  timeline: Timeline;
  actions: Sections;
  openSectionCard: SectionCard;
  setOpenSectionCard: SetSectionCard;
  tt: Translate;
}) {
  const { updateSection, duplicateSectionById, removeSection } = actions;
  const selectedSectionIndexInSong = sections.indexOf(selectedSection);
  const selectedSectionDuration = timeline.spans[selectedSectionIndexInSong]?.duration ?? 0;

  return (
    <>
      <div className="section-card-head">
        <button
          type="button"
          className="section-card-toggle"
          aria-expanded={openSectionCard === 'detail'}
          aria-controls="section-detail-body"
          onClick={() => setOpenSectionCard((open) => (open === 'detail' ? null : 'detail'))}
        >
          <span className="section-toggle-text">
            <span className="eyebrow">
              {tt('inspector.section-number', selectedSectionIndexInSong + 1)}
            </span>
            <span className="card-title-row">
              <span className="section-toggle-title">
                {selectedSection.name || tt('notify.section-empty-name')}
              </span>
              <span
                className="duration-pill"
                aria-label={tt('inspector.duration', formatTime(selectedSectionDuration))}
              >
                <UiIcon name="stopwatch" size={13} />
                {formatTime(selectedSectionDuration)}
              </span>
            </span>
          </span>
          <UiIcon name="chevron" size={16} />
        </button>
        <div className="section-head-actions">
          <button
            type="button"
            className="section-icon-btn copy"
            onClick={() => duplicateSectionById(selectedSection.id)}
            aria-label={tt('inspector.copy-section')}
            title={tt('inspector.copy-section')}
          >
            <UiIcon name="copy" size={15} />
          </button>
          <button
            type="button"
            className="section-icon-btn danger"
            onClick={() => removeSection(selectedSection.id)}
            aria-label={tt('inspector.delete-section')}
            title={tt('inspector.delete-section')}
          >
            <UiIcon name="trash" size={15} />
          </button>
        </div>
      </div>

      {openSectionCard === 'detail' ? (
        <div id="section-detail-body" className="section-detail-body">
          <label className="field section-name-field">
            <span>{tt('inspector.section-name')}</span>
            <span className="input-with-icon">
              <input
                value={selectedSection.name}
                maxLength={40}
                onChange={(event) =>
                  updateSection(selectedSection.id, { name: event.target.value })
                }
              />
              <UiIcon name="pencil" size={15} />
            </span>
          </label>

          <SectionSettings
            selectedSection={selectedSection}
            updateSection={updateSection}
            tt={tt}
          />

          <div className="inspector-note plain">
            <UiIcon name="info" size={15} />
            <p>{tt('inspector.section-deleted-note')}</p>
          </div>
        </div>
      ) : null}
    </>
  );
}
