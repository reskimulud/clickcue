import { actions, type Control } from '@/lib/midi';
import { useMidiController } from '../hooks/useMidiController';
import { useMidiMapping } from '../hooks/useMidiMapping';
import type { Playback } from '../hooks/usePlayback';
import type { Translate } from '../types';

type Props = { playback: Playback; sectionCount: number; tt: Translate };

function label(control: Control, tt: Translate) {
  return tt('midi.' + control.kind, control.number, control.channel);
}

function MappingList({ input, playback, sectionCount, tt }: Props & { input: MIDIInput }) {
  const { mappings, learning, conflict, learn, clear, reset } = useMidiMapping(
    input,
    playback,
    sectionCount,
  );
  return (
    <>
      <p className="hint">{tt('midi.local')}</p>
      <div role="status" className="check-result">
        {learning &&
          (conflict
            ? tt('midi.conflict', tt('midi.' + conflict))
            : tt('midi.wait', tt('midi.' + learning)))}
      </div>
      <ul className="midi-mappings">
        {actions.map((action) => {
          const name = tt('midi.' + action);
          const active = learning === action;
          const control = mappings[action];
          const verb = tt(active ? 'midi.cancel' : 'midi.learn');
          return (
            <li key={action}>
              <div>
                {name}
                <span className="hint">{control ? label(control, tt) : tt('midi.empty')}</span>
              </div>
              <button
                className="btn subtle"
                type="button"
                aria-label={verb + ' ' + name}
                aria-pressed={active}
                disabled={!!learning && !active}
                onClick={() => learn(active ? null : action)}
              >
                {verb}
              </button>
              <button
                type="button"
                className="btn subtle"
                disabled={!control || !!learning}
                aria-label={tt('midi.clear', name)}
                title={tt('midi.clear', name)}
                onClick={() => clear(action)}
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="btn subtle"
        onClick={reset}
        disabled={!!learning || !Object.keys(mappings).length}
      >
        {tt('midi.reset')}
      </button>
    </>
  );
}

export default function MidiSettings(props: Props) {
  const { tt, playback } = props;
  const { devices, status, input, connect, disconnect, choose, hasAccess } = useMidiController();
  const connected = hasAccess || status === 'requesting';
  return (
    <section className="panel preflight midi" aria-labelledby="midi-title">
      <h2 id="midi-title">{tt('midi.title')}</h2>
      <div className="check-body">
        <p role="status" className={input ? 'ready' : 'hint'}>
          {tt('midi.' + (status === 'select' && !devices.length ? 'none' : status))}
        </p>
        {hasAccess && devices.length > 0 && (
          <div className="midi-inputs" role="group" aria-label={tt('midi.input')}>
            {devices.map((port, index) => (
              <button
                key={port.id}
                type="button"
                className="btn subtle"
                aria-pressed={input === port}
                disabled={status === 'opening'}
                onClick={() => {
                  if (input !== port) void choose(port);
                }}
              >
                {index + 1} · {port.name || tt('midi.input')}
              </button>
            ))}
          </div>
        )}
        {status !== 'unsupported' && (
          <button
            type="button"
            className="btn subtle"
            onClick={connected ? disconnect : () => void connect()}
          >
            {tt(connected ? 'midi.disconnect' : 'midi.connect')}
          </button>
        )}
        {input && playback.failure?.kind === 'context' && (
          <p className="hint">{tt('midi.unlock')}</p>
        )}
        {input && <MappingList key={input.id} input={input} {...props} />}
      </div>
    </section>
  );
}
