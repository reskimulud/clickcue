import { useRef, useState } from 'react';
import type { SnapMode } from '@/lib/timeline';
import type { Playback } from '../hooks/usePlayback';
import { useCommands } from './EditorCommands';

function seconds(time: number) {
  return String(Number(time.toFixed(6)));
}

export default function RehearsalControls({
  playback,
  duration,
}: {
  playback: Playback;
  duration: number;
}) {
  const { tt, run, enabled } = useCommands();
  const { playhead, rehearsal } = playback;
  const { snap, setSnap, bounds, loop } = rehearsal;
  const dialog = useRef<HTMLDialogElement>(null);
  const [invalid, setInvalid] = useState(false);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  function open() {
    setA(seconds(bounds?.start ?? 0));
    setB(seconds(bounds?.end ?? duration));
    setInvalid(false);
    dialog.current?.showModal();
  }
  function close() {
    dialog.current?.close();
  }
  const label = tt('rehearsal.loop');
  const description = bounds
    ? tt('rehearsal.start') +
      ' ' +
      seconds(bounds.start) +
      ' · ' +
      tt('rehearsal.end') +
      ' ' +
      seconds(bounds.end)
    : undefined;
  const status = tt(loop ? 'rehearsal.on' : 'rehearsal.off');
  return (
    <div className="rehearsal">
      <label className="snap-control">
        <span>{tt('rehearsal.snap')}</span>
        <select
          aria-label={tt('rehearsal.snap')}
          value={snap}
          onChange={(event) => setSnap(event.target.value as SnapMode)}
        >
          <option value="off">{tt('rehearsal.off')}</option>
          <option value="beat">{tt('inspector.beat')}</option>
          <option value="half">{tt('rehearsal.half')}</option>
        </select>
      </label>
      <button
        type="button"
        className={loop ? 'btn primary small' : 'btn subtle small'}
        aria-pressed={!!loop}
        aria-haspopup="dialog"
        disabled={!duration}
        onClick={open}
        title={description}
        aria-describedby={bounds ? 'loop-bounds' : undefined}
      >
        {label} · {status}
      </button>
      {bounds && (
        <span hidden id="loop-bounds">
          {description}
        </span>
      )}
      <dialog
        ref={dialog}
        className="command-menu loop-dialog"
        aria-label={label}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        <form
          className="command-body"
          onChange={() => setInvalid(false)}
          onSubmit={(e) => {
            e.preventDefault();
            if (rehearsal.setCustom(Number(a), b === seconds(duration) ? duration : Number(b)))
              close();
            else setInvalid(true);
          }}
        >
          <header>
            <strong>
              {label} · {status}
            </strong>
            <button
              type="button"
              className="command-close"
              aria-label={tt('commands.close')}
              onClick={close}
            >
              ×
            </button>
          </header>
          <p className="hint">{tt('rehearsal.hint')}</p>
          <button
            type="button"
            className="btn subtle small"
            disabled={!enabled('loopSection')}
            onClick={() => {
              run('loopSection');
              close();
            }}
          >
            {tt('rehearsal.section')}
          </button>
          <div className="loop-pair">
            {(['start', 'end'] as const).map((edge) => {
              const start = edge === 'start';
              const set = start ? setA : setB;
              const name = tt('rehearsal.' + edge);
              return (
                <div key={edge} className="field">
                  <label>
                    {name}
                    <input
                      type="number"
                      required
                      min="0"
                      max={seconds(duration)}
                      step="any"
                      value={start ? a : b}
                      onChange={(e) => set(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn subtle small"
                    aria-label={tt('rehearsal.here') + ' · ' + name}
                    onClick={() => {
                      set(seconds(playhead));
                      setInvalid(false);
                    }}
                  >
                    {tt('rehearsal.here')}
                  </button>
                </div>
              );
            })}
          </div>
          {invalid && <span role="alert">{tt('rehearsal.invalid')}</span>}
          <button className="btn primary small" type="submit">
            {tt('rehearsal.apply')}
          </button>
          {bounds && (
            <div className="loop-pair">
              <button
                type="button"
                className="btn subtle small"
                onClick={() => {
                  rehearsal.toggle();
                  close();
                }}
              >
                {tt(loop ? 'rehearsal.disable' : 'rehearsal.enable')}
              </button>
              <button
                type="button"
                className="btn subtle small"
                onClick={() => {
                  rehearsal.clear();
                  close();
                }}
              >
                {tt('rehearsal.clear')}
              </button>
            </div>
          )}
        </form>
      </dialog>
    </div>
  );
}
