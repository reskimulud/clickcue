import { setTimeout as delay } from 'node:timers/promises';

const health = 'http://127.0.0.1:3001/health';

// Only release the web command when the expected local service is listening.
export async function waitForLocalApi(timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const response = await fetch(health, {
      redirect: 'manual',
      signal: AbortSignal.timeout(1500),
    }).catch(() => null);
    if (response) {
      const status = await response.json().catch(() => null);
      if (
        response.ok &&
        status !== null &&
        typeof status === 'object' &&
        'ok' in status &&
        status.ok === true &&
        'service' in status &&
        status.service === 'clickcue-api'
      )
        return;
      throw new Error('Unexpected response on port 3001. Stop the other service and retry.');
    }
    await delay(200);
  }
  throw new Error(
    `NestJS did not respond at ${health} within ${timeoutMs / 1000}s. Run npm run dev:api alone to diagnose startup.`,
  );
}

if (import.meta.main) {
  await waitForLocalApi();
  console.log('ClickCue API ready. Starting Next.js...');
}
