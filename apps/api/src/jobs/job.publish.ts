// Moves events from the outbox table to the queue. On AWS this goes to EventBridge, which feeds the queues.
import type { Queue } from "../adapters/adapter.queue.js";
import * as outboxRepo from "../repos/repo.outbox.js";

export const publishOutbox = (queue: Queue) =>
  outboxRepo.publishBatch((row) => queue.send(JSON.stringify({ id: String(row.id), type: row.event_type, orderId: row.aggregate_id })));
