import { useEffect, useState } from 'react';

type Status = 'off' | 'requesting' | 'awake' | 'released' | 'denied' | 'unsupported';
export function useWakeLock() {
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState<Status>(() =>
    typeof navigator.wakeLock?.request === 'function' ? 'off' : 'unsupported',
  );
  useEffect(() => {
    if (!enabled) return;
    let lock: WakeLockSentinel | undefined;
    let generation = 0;
    const release = () => {
      generation++;
      if (lock) void lock.release().catch(() => undefined);
      lock = undefined;
    };
    async function acquire() {
      release();
      if (document.visibilityState !== 'visible') {
        setStatus('released');
        return;
      }
      const request = generation;
      setStatus('requesting');
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (generation !== request) {
          await sentinel.release();
          return;
        }
        lock = sentinel;
        setStatus(sentinel.released ? 'released' : 'awake');
        sentinel.addEventListener(
          'release',
          () => {
            if (generation === request) {
              lock = undefined;
              setStatus('released');
            }
          },
          { once: true },
        );
      } catch {
        if (generation === request) {
          setStatus('denied');
          setEnabled(false);
        }
      }
    }
    const visible = () => void acquire();
    const leave = () => {
      release();
      setStatus('released');
    };
    visible();
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', visible);
    return () => {
      release();
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', visible);
    };
  }, [enabled]);
  function toggle() {
    setStatus('off');
    setEnabled(!enabled);
  }
  return { enabled, status, toggle };
}
