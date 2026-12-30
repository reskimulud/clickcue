import { Logger } from '@nestjs/common';

export interface CounterStore {
  incr(key: string, ttlSeconds: number): Promise<{ count: number }>;
  incrBy(key: string, amount: number, ttlSeconds: number): Promise<{ count: number }>;
}

class MemoryCounter implements CounterStore {
  private readonly values = new Map<string, { count: number; expiresAt: number }>();

  private bump(key: string, amount: number, ttlSeconds: number): { count: number } {
    const now = Date.now();
    const current = this.values.get(key);
    const base = current && current.expiresAt > now ? current.count : 0;
    const count = base + amount;
    this.values.set(key, { count, expiresAt: now + ttlSeconds * 1000 });
    return { count };
  }

  async incr(key: string, ttlSeconds: number): Promise<{ count: number }> {
    return this.bump(key, 1, ttlSeconds);
  }

  async incrBy(key: string, amount: number, ttlSeconds: number): Promise<{ count: number }> {
    return this.bump(key, amount, ttlSeconds);
  }
}

// Upstash Redis REST API with command arrays; no SDK needed.
class UpstashCounter implements CounterStore {
  constructor(
    private readonly url: string,
    private readonly token: string,
  ) {}

  private async command(args: Array<string | number>): Promise<unknown> {
    const res = await fetch(this.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
    const data = (await res.json()) as { result?: unknown; error?: string };
    if (data.error || !Number.isSafeInteger(data.result))
      throw new Error('Invalid counter response');
    return data.result;
  }

  async incr(key: string, ttlSeconds: number): Promise<{ count: number }> {
    const count = Number(await this.command(['INCR', key]));
    if (count === 1) await this.command(['EXPIRE', key, ttlSeconds]);
    return { count };
  }

  async incrBy(key: string, amount: number, ttlSeconds: number): Promise<{ count: number }> {
    const count = Number(await this.command(['INCRBY', key, amount]));
    if (count === amount) await this.command(['EXPIRE', key, ttlSeconds]);
    return { count };
  }
}

// shortcut: without Upstash env vars counters live in one process only; set UPSTASH_REDIS_REST_* for serverless/VPS-wide limits.
export function createCounterStore(): CounterStore {
  const url = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return new UpstashCounter(url, token);
  new Logger('CounterStore').warn(
    'UPSTASH_REDIS_REST_URL/TOKEN is empty: rate limit & budget are in-memory per process only.',
  );
  return new MemoryCounter();
}
