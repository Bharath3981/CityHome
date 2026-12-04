// A fixed window counter in Redis, so every server of the API counts together.
import { redis } from "../repos/repo.redis.js";

// One script, so counting and setting the expiry cannot be separated (a counter without expiry would block for ever).
const COUNT = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return { n, redis.call('PTTL', KEYS[1]) }`;

export interface Hit {
  allowed: boolean;
  remaining: number;
  resetSeconds: number;
}

// null: Redis is away, nothing could be counted.
export async function hit(key: string, limit: number, windowSeconds: number): Promise<Hit | null> {
  try {
    const store = await redis();
    if (!store) return null;
    const [count, ttl] = (await store.eval(COUNT, 1, `rate:${key}`, windowSeconds * 1000)) as [number, number];
    return { allowed: count <= limit, remaining: Math.max(0, limit - count), resetSeconds: Math.max(1, Math.ceil(ttl / 1000)) };
  } catch {
    return null;
  }
}
