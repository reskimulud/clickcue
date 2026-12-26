import type { Preflight } from '../hooks/usePreflight';
import type { Playback } from '../hooks/usePlayback';
import type { Translate } from '../types';

type Props = { data: Preflight; playback: Playback; tt: Translate };
function Diagnostics({ data, playback, tt }: Props) {
  const { result } = playback.checks;
  return (
    <details className="diagnostics">
      <summary>{tt('check.diagnostics')}</summary>
      <dl>
        {[
          ['network', tt(data.online ? 'check.online' : 'check.offline')],
          ['rate', result.rate ? result.rate + ' Hz' : '—'],
          ['time', result.last ? new Date(result.last).toLocaleTimeString() : '—'],
          ['decoded', result.report?.checked ?? '—'],
          ['broken', result.report ? data.brokenCues.length + data.brokenFiles.length : '—'],
          ['shell', tt('check.' + data.offline.shell)],
          ['saved', tt('check.' + data.offline.saved)],
          ['clips', tt('check.' + data.offline.clips)],
        ].map(([key, value]) => (
          <div key={key}>
            <dt>{tt('check.' + key)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function assetState(data: Preflight) {
  const statuses: string[] = Object.values(data.offline);
  return (
    ['checking', 'unsupported', 'failed', 'missing', 'unknown'].find((s) => statuses.includes(s)) ??
    'ready'
  );
}

function CheckRows({ data, tt }: Pick<Props, 'data' | 'tt'>) {
  const { cues, missingCues, disconnected, refs } = data;
  const assets = assetState(data);
  const rows = [
    ['context', data.context, ''],
    [
      'voices',
      !cues.length
        ? 'na'
        : missingCues.length
          ? 'missing'
          : data.brokenCues.length
            ? 'failed'
            : 'ready',
      cues.length ? cues.length - missingCues.length + '/' + cues.length : '',
    ],
    [
      'files',
      !refs ? 'na' : disconnected.length ? 'missing' : data.brokenFiles.length ? 'failed' : 'ready',
      refs ? refs - disconnected.length + '/' + refs : '',
    ],
    ['decode', data.decoding, ''],
    ['assets', assets, ''],
  ];
  return (
    <dl>
      {rows.map(([label, status, count]) => (
        <div key={label} data-check={label}>
          <dt>
            {tt('check.' + label)} {count}
          </dt>
          <dd className={status}>{tt('check.' + status)}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function PreflightPanel({ data, playback, tt }: Props) {
  const { busy, result, run, stop } = playback.checks;
  const { playing, clickLevel } = playback;
  const { offlineReady, supported } = data;
  const refs = data.refs;
  const assets = assetState(data);
  const issues = data.attention || (!offlineReady && assets !== 'checking');
  function check() {
    void data.refresh();
    if (supported) void run(false, clickLevel);
  }
  return (
    <section className="panel preflight" aria-label={tt('check.title')}>
      <details open>
        <summary>
          {tt('check.title')}
          <span className={'check-overview ' + (issues ? 'missing' : '')}>
            {tt(
              issues
                ? 'check.attention'
                : data.context === 'ready' && data.decoding !== 'unknown' && offlineReady
                  ? 'check.ready'
                  : 'check.pending',
            )}
          </span>
        </summary>
        <div className="check-body">
          <CheckRows data={data} tt={tt} />
          <div className="check-actions">
            {busy ? (
              <button type="button" className="btn subtle" onClick={stop}>
                {tt('check.cancel')}
              </button>
            ) : (
              <>
                <button type="button" className="btn subtle" disabled={playing} onClick={check}>
                  {tt(result.last ? 'check.again' : 'check.run')}
                </button>
                <button
                  type="button"
                  className="btn subtle"
                  disabled={playing || !supported || !playback.canPlayClick}
                  onClick={() => void run(true, clickLevel)}
                >
                  {tt('check.sound')}
                </button>
              </>
            )}
          </div>
          <p className="hint">{tt(playback.canPlayClick ? 'check.listen' : 'playback.muted')}</p>
          <div className="check-result" role="status" aria-atomic="true">
            {busy
              ? tt('check.checking')
              : result.error
                ? tt('playback.context')
                : result.sounded
                  ? tt('check.heard')
                  : result.report
                    ? tt(
                        data.decoding === 'failed' ? 'check.bad' : 'check.done',
                        result.report.checked,
                      )
                    : null}
          </div>
          {assets !== 'checking' && !offlineReady ? (
            <p className="hint">
              {tt(
                data.offline.shell === 'unsupported'
                  ? 'check.noCache'
                  : data.offline.shell === 'ready'
                    ? 'check.saveHint'
                    : 'check.prepareHint',
              )}
            </p>
          ) : null}
          {refs > 0 ? <p className="hint">{tt('check.reconnect')}</p> : null}
          {data.offline.shell !== 'unsupported' ? (
            <button
              className="btn subtle small"
              disabled={playing || !!busy || !data.online || assets === 'checking'}
              onClick={() => void data.refresh(true)}
            >
              {tt('check.prepare')}
            </button>
          ) : null}
          <Diagnostics data={data} playback={playback} tt={tt} />
        </div>
      </details>
    </section>
  );
}
