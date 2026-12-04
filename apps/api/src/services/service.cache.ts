// Cache-aside: look in Redis; on a miss read the database and keep the answer for a while.
// Any trouble with Redis means "miss", never an error for the shopper.
import { redis } from "../repos/repo.redis.js";

const VERSION = "catalog:version";
// Requests of this server that miss the same key at the same moment share one database read (no stampede).
const loading = new Map<string, Promise<unknown>>();

// A little randomness, so that keys filled together do not all expire together.
const jitter = (seconds: number) => seconds + Math.floor(Math.random() * Math.ceil(seconds / 10));

export async function cached<T>(name: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  let key: string | null = null;
  try {
    const store = await redis();
    if (store) {
      key = `catalog:v${(await store.get(VERSION)) ?? 0}:${name}`;
      const hit = await store.get(key);
      if (hit !== null) return JSON.parse(hit) as T;
    }
  } catch {
    // a miss
  }
  const flight = key ?? name;
  let pending = loading.get(flight) as Promise<T> | undefined;
  if (!pending) {
    pending = load()
      .then(async (value) => {
        if (key) await (await redis())?.set(key, JSON.stringify(value), "EX", jitter(ttlSeconds)).catch(() => {});
        return value;
      })
      .finally(() => loading.delete(flight));
    loading.set(flight, pending);
  }
  return pending;
}

// After the catalog changes: a new version number, so every old key is simply never read again and expires.
export async function invalidateCatalog(): Promise<boolean> {
  const store = await redis();
  if (!store) return false;
  await store.incr(VERSION);
  return true;
}
