import type { SongSync } from './songSync';

const AFTER_EDIT = 10_000;
const FIRST_RETRY = 5_000;
const LAST_RETRY = 5 * 60_000;

/**
 * Decides when to sync. It checks when Studio opens, returns to the front or
 * comes back online, but never on a timer, so an idle database can sleep.
 */
export function scheduleSync(
  sync: Pick<SongSync, 'run' | 'status'>,
  window: EventTarget,
  document: EventTarget,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let stopped = false;

  function wait(delay: number) {
    clearTimeout(timer);
    if (!stopped) timer = setTimeout(now, delay);
  }
  function now() {
    clearTimeout(timer);
    void sync
      .run()
      .catch(() => 'waiting' as const)
      .then((status) => {
        if (status !== 'waiting') failures = 0;
        else wait(Math.min(LAST_RETRY, FIRST_RETRY * 2 ** failures++));
      });
  }

  // A hidden page may never return, so leaving also sends what is waiting.
  window.addEventListener('online', now);
  document.addEventListener('visibilitychange', now);
  now();
  return {
    edited: () => wait(AFTER_EDIT),
    stop() {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener('online', now);
      document.removeEventListener('visibilitychange', now);
    },
  };
}
