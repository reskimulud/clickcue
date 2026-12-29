// The database can sleep when nothing changed. Coalesce simultaneous wakeups
// and never replace a newer edit's idle deadline with an older request's retry.
export function scheduleSync(run: () => Promise<boolean>, target: EventTarget, page: EventTarget) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let retry = 5000;
  let stopped = false;
  let running = false;
  let again = false;

  function wait(ms: number) {
    clearTimeout(timer);
    timer = setTimeout(now, ms);
  }
  function now() {
    clearTimeout(timer);
    timer = undefined;
    if (stopped) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    void run()
      .catch(() => true)
      .then((waiting) => {
        running = false;
        if (stopped) return;
        if (!waiting) retry = 5000;
        if (again) {
          again = false;
          now();
        } else if (waiting && !timer) {
          wait(retry);
          retry = Math.min(300000, retry * 2);
        }
      });
  }

  target.addEventListener('online', now);
  page.addEventListener('visibilitychange', now);
  now();
  return {
    now,
    edited: () => wait(10000),
    stop() {
      stopped = true;
      clearTimeout(timer);
      target.removeEventListener('online', now);
      page.removeEventListener('visibilitychange', now);
    },
  };
}
