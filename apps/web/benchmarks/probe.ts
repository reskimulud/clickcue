// Inject into the isolated benchmark page only. Weak references allow an
// explicit GC probe without the instrumentation keeping decoded PCM alive.
export function installProbe() {
  const buffers: WeakRef<AudioBuffer>[] = [];
  const frames: number[] = [];
  const stats = {
    start: 0,
    first: 0,
    ready: 0,
    decodes: 0,
    decodeMs: 0,
    active: 0,
    peak: 0,
    waves: 0,
    wavePeak: 0,
    waveStart: 0,
    waveEnd: 0,
    reads: 0,
    sources: 0,
    longTasks: 0,
  };
  let waves = 0;
  const now = () => performance.now();
  const proto = BaseAudioContext.prototype;
  const decode = proto.decodeAudioData;
  proto.decodeAudioData = async function (bytes) {
    const offline = this instanceof OfflineAudioContext;
    const before = now();
    if (offline) {
      stats.waveStart ||= before;
      stats.wavePeak = Math.max(stats.wavePeak, ++waves);
      stats.waves++;
    } else {
      stats.decodes++;
      stats.peak = Math.max(stats.peak, ++stats.active);
    }
    try {
      const result = await decode.call(this, bytes);
      buffers.push(new WeakRef(result));
      return result;
    } finally {
      if (offline) waves--;
      else {
        stats.active--;
        stats.decodeMs += now() - before;
      }
    }
  };
  new MutationObserver(() => {
    if (
      !document.querySelector('.ref-placeholder') &&
      document.querySelector('.waveform-canvas') &&
      !stats.waveEnd
    )
      stats.waveEnd = now();
  }).observe(document, { subtree: true, childList: true });
  const read = AnalyserNode.prototype.getFloatTimeDomainData;
  AnalyserNode.prototype.getFloatTimeDomainData = function (data) {
    stats.reads++;
    read.call(this, data);
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    start.apply(this, args);
    stats.first ||= now() - stats.start;
    stats.sources++;
  };
  // Playback installs its 25 ms refill timer after scheduling initial sources.
  window.setInterval = new Proxy(window.setInterval, {
    apply(target, self, args) {
      if (args[1] === 25 && stats.sources && !stats.ready) stats.ready = now() - stats.start;
      return Reflect.apply(target, self, args);
    },
  });
  document.addEventListener(
    'click',
    (e) => {
      if (
        !(e.target instanceof Element) ||
        e.target.closest('.transport .primary')?.textContent?.trim() !== 'Play'
      )
        return;
      Object.assign(stats, {
        first: 0,
        ready: 0,
        decodes: 0,
        decodeMs: 0,
        reads: 0,
        peak: 0,
        sources: 0,
        longTasks: 0,
        start: now(),
      });
      frames.length = 0;
    },
    true,
  );
  if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
    new PerformanceObserver((list) => {
      stats.longTasks += list.getEntries().length;
    }).observe({ type: 'longtask' });
  }
  function frame(time: number) {
    frames.push(time);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  Object.assign(window, {
    probe: stats,
    sample: () => {
      const gaps = frames
        .slice(1)
        .map((v, i) => v - frames[i]!)
        .sort((a, b) => a - b);
      let retained = 0,
        pcm = 0;
      for (const weak of buffers) {
        const buffer = weak.deref();
        if (buffer) {
          retained++;
          pcm += buffer.length * 4 * buffer.numberOfChannels;
        }
      }
      return {
        ...stats,
        elapsed: now() - stats.start,
        waveMs: stats.waveEnd - stats.waveStart,
        p95: gaps[Math.ceil(gaps.length * 0.95) - 1],
        retained,
        pcmMiB: pcm / 2 ** 20,
      };
    },
  });
}
