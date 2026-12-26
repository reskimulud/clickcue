// Claim work only when a slot is free. In-flight browser decodes cannot be
// interrupted, so consumers must also check ownership before publishing.
export async function runLimited<T>(
  items: readonly T[],
  limit: number,
  signal: AbortSignal,
  process: (item: T, index: number) => Promise<void>,
) {
  let next = 0;
  let failed = false;
  async function worker() {
    while (!failed && !signal.aborted && next < items.length) {
      const index = next++;
      try {
        await process(items[index]!, index);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(items.length, limit) }, worker));
}

// Encoded size is only a hint. Bound simultaneous file reads more tightly
// for large inputs without assuming their decoded size.
export function decodeLimit(files: Record<string, Blob>) {
  return Object.values(files).some((file) => file.size > 8 * 2 ** 20) ? 2 : 4;
}
