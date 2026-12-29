import { scheduleSync } from './syncSchedule';
import { draftApi, SyncError } from './cloudApi';
import { answerKey, idbDel, pendingAnswers } from './storage';

// Retry only for a confirmed session, even when the revision itself conflicted.
async function sendAnswers(owner: string, signal: AbortSignal) {
  if (process.env.CLICKCUE_MCP !== 'on' || signal.aborted) return false;
  const api = draftApi(owner, signal);
  for (const answer of await pendingAnswers(owner)) {
    if (signal.aborted) break;
    try {
      if (answer.expires > Date.now()) await api.answer(answer.project, answer.digest);
    } catch (error) {
      if (!(error instanceof SyncError) || error.reason !== 'removed') return true;
    }
    await idbDel('kv', answerKey(answer));
  }
  return false;
}

export function scheduleStudioSync(
  run: () => Promise<boolean>,
  owner: string,
  signal: AbortSignal,
) {
  return scheduleSync(
    async () => {
      const retry = await run();
      return (await sendAnswers(owner, signal)) || retry;
    },
    window,
    document,
  );
}
