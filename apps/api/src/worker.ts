// The background process: publishes the outbox and works through the queue. Start it next to the API: yarn worker
// On AWS each part becomes a Lambda (Phase 10).
import { pino } from "pino";
import { fileMailer } from "./adapters/adapter.mail.js";
import { closeQueues, openQueue } from "./adapters/adapter.queue.js";
import { env } from "./config/env.js";
import { consume } from "./jobs/job.consume.js";
import { orderEmail } from "./jobs/job.order-email.js";
import { publishOutbox } from "./jobs/job.publish.js";
import { db } from "./repos/repo.client.js";

const log = pino({ level: env.LOG_LEVEL });
let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => (stopping = true));
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// A failure (database or queue away) is logged and tried again; it never ends the worker.
async function forever(name: string, step: () => Promise<number>, idleMs: number): Promise<void> {
  while (!stopping) {
    try {
      const done = await step();
      if (done) log.info({ done }, name);
      else await pause(idleMs);
    } catch (error) {
      log.error({ err: error }, `${name} failed`);
      await pause(5000);
    }
  }
}

const queue = await openQueue(env.ORDER_QUEUE);
log.info({ queue: env.ORDER_QUEUE }, "worker started");
await Promise.all([
  forever("published", () => publishOutbox(queue), 2000),
  forever("handled", () => consume(queue, (body) => orderEmail(body, fileMailer), log, 5), 0),
]);
await db.$disconnect();
closeQueues();
