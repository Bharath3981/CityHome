// The one connection to Redis. Everything kept there may be lost at any time, and Redis may be away: callers get
// null and carry on. So commands fail fast instead of waiting.
import { Redis } from "ioredis";
import { env } from "../config/env.js";

let client: Redis | undefined;

function connect(url: string): Redis {
  const redis = new Redis(url, {
    commandTimeout: 200,
    connectTimeout: 500,
    maxRetriesPerRequest: 0,
    enableOfflineQueue: false, // while disconnected a command fails at once
    retryStrategy: (attempt) => Math.min(attempt * 200, 5000),
  });
  redis.on("error", () => {}); // reconnecting is automatic; the callers report what they could not do
  return redis;
}

// The client when it can take a command now, otherwise null.
export async function redis(): Promise<Redis | null> {
  if (!env.REDIS_URL) return null;
  client ??= connect(env.REDIS_URL);
  if (client.status === "connecting" || client.status === "connect") {
    const waiting = client;
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        waiting.off("ready", done);
        waiting.off("close", done);
        resolve();
      };
      const timer = setTimeout(done, 500);
      waiting.once("ready", done);
      waiting.once("close", done);
    });
  }
  return client.status === "ready" ? client : null;
}

export async function closeRedis(): Promise<void> {
  const open = client;
  client = undefined;
  if (open) await open.quit().catch(() => open.disconnect());
}
