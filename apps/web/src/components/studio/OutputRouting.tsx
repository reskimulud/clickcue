import type { Routes } from '@/lib/mix';
import type { ReferenceTrack } from '@/lib/types';
import type { Mixer } from './hooks/useMixer';
import type { Translate } from './types';

export default function OutputRouting({
  mixer,
  references,
  tt,
}: {
  mixer: Mixer;
  references: ReferenceTrack[];
  tt: Translate;
}) {
  function row(key: keyof Routes, label: string) {
    const value = mixer.routes[key] ?? 'stereo';
    return (
      <label key={key}>
        <span>{label}</span>
        <select
          value={value}
          data-output={value}
          onChange={(event) => {
            const next = event.target.value;
            if (next === 'stereo' || next === 'left' || next === 'right')
              mixer.setOutput(key, next);
          }}
        >
          <option value="stereo">{tt('output.stereo')}</option>
          <option value="left">{tt('output.left')}</option>
          <option value="right">{tt('output.right')}</option>
        </select>
      </label>
    );
  }
  return (
    <div className="output-routing" role="group" aria-label={tt('output.title')}>
      {row('click', tt('arrange.track.click-title'))}
      {row('cue', tt('arrange.track.cue-title'))}
      {references.map((track, i) =>
        row(
          `reference:${track.sha256}`,
          tt('arrange.track.reference-index', i + 1) + ' · ' + track.name,
        ),
      )}
      <p className="hint">{tt('output.hint')}</p>
      <button
        type="button"
        className="btn subtle small"
        disabled={!Object.keys(mixer.routes).length}
        onClick={mixer.resetRoutes}
      >
        {tt('output.reset')}
      </button>
    </div>
  );
}
