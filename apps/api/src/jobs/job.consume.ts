// Takes messages and hands them to a handler. Success: delete. Failure: try again later, waiting longer each time.
import type { Queue } from "../adapters/adapter.queue.js";

export interface JobLog {
  error(details: object, message: string): void;
}

// 5, 10, 20, 40 ... seconds, at most 5 minutes, with a random part so that many failures don't all return together.
export const backoffSeconds = (receives: number, random = Math.random()) => Math.min(Math.round(5 * 2 ** (receives - 1) * (0.5 + random / 2)), 300);

export async function consume(queue: Queue, handle: (body: string) => Promise<void>, log: JobLog, waitSeconds: number, delay = backoffSeconds): Promise<number> {
  const messages = await queue.receive(waitSeconds);
  // One after another: two copies of one message in the same batch must not both pass the "already done?" check.
  for (const message of messages) {
    try {
      await handle(message.body);
      await queue.done(message.receipt);
    } catch (error) {
      log.error({ err: error, receives: message.receives }, "message not handled");
      await queue.retryIn(message.receipt, delay(message.receives));
    }
  }
  return messages.length;
}
