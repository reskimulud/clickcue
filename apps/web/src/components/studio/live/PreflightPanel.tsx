import type { ReactNode } from 'react';
import { useText } from '@/components/hooks/useText';
import { intlLocale } from '@/lib/format';
import type { Preflight } from '../hooks/usePreflight';
import type { Playback } from '../hooks/usePlayback';
import type { Translate } from '../types';

type Props = { data: Preflight; playback: Playback; tt: Translate };
function Diagnostics({ data, playback, tt }: Props) {
  const { locale } = useText();
  const { result } = playback.checks;
  return (
    <details className="diagnostics">
      <summary>{tt('check.diagnostics')}</summary>
      <dl>
        {[
          ['network', tt(data.online ? 'check.online' : 'check.offline')],
          ['rate', result.rate ? result.rate + ' Hz' : '—'],
          [
            'time',
            result.last ? new Date(result.last).toLocaleTimeString(intlLocale(locale)) : '—',
          ],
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
          <dd className={status} aria-live={label === 'assets' ? 'polite' : undefined}>
            {tt('check.' + status)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function CheckResult({ playback, data, tt }: Props) {
  const { busy, result } = playback.checks;
  return (
    <div className="check-result" role="status" aria-atomic="true">
      {busy
        ? tt('check.checking')
        : result.partial
          ? tt('check.partial', result.report?.checked ?? 0)
          : result.error
            ? tt('playback.context')
            : result.sounded
              ? tt('check.heard.' + result.sounded)
              : result.report
                ? tt(data.decoding === 'failed' ? 'check.bad' : 'check.done', result.report.checked)
                : null}
    </div>
  );
}
function CheckActions({ data, playback, tt }: Props) {
  const { busy, result, run, stop } = playback.checks;
  const { playing, clickLevel } = playback;
  const { supported } = data;
  function check() {
    void data.refresh();
    if (supported) void run('decode', clickLevel);
  }
  return (
    <div className="check-actions">
      <button
        type="button"
        className="btn subtle"
        disabled={playing || busy === 'sound'}
        onClick={busy === 'decode' ? stop : check}
      >
        {tt(busy === 'decode' ? 'check.cancel' : result.last ? 'check.again' : 'check.run')}
      </button>
      <button
        type="button"
        className="btn subtle"
        disabled={playing || busy === 'decode' || !supported || !playback.canPlayClick}
        onClick={busy === 'sound' ? stop : () => void run('sequence', clickLevel)}
      >
        {tt(busy === 'sound' ? 'check.cancel' : 'check.sound')}
      </button>
      {(['left', 'right'] as const).map((side) => (
        <button
          key={side}
          type="button"
          className="btn subtle"
          disabled={playing || !!busy || !supported || !playback.canPlayClick}
          onClick={() => void run(side, clickLevel)}
        >
          {tt('check.test.' + side)}
        </button>
      ))}
    </div>
  );
}

export default function PreflightPanel({
  data,
  playback,
  tt,
  children,
}: Props & { children: ReactNode }) {
  const { busy } = playback.checks;
  const { playing } = playback;
  const { offlineReady } = data;
  const refs = data.refs;
  const assets = assetState(data);
  const issues =
    !playback.canPlayClick || data.attention || (!offlineReady && assets !== 'checking');
  return (
    <section className="panel preflight" id="preflight" aria-label={tt('check.title')}>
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
          <CheckActions playback={playback} tt={tt} data={data} />
          <p className="hint">{tt(playback.canPlayClick ? 'check.listen' : 'playback.muted')}</p>
          <CheckResult data={data} tt={tt} playback={playback} />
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
          {children}
          <Diagnostics data={data} playback={playback} tt={tt} />
        </div>
      </details>
    </section>
  );
}
