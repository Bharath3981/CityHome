import type { Prisma } from "@prisma/client";
import { db } from "./repo.client.js";

export interface OutboxRow {
  id: bigint;
  aggregate_id: string;
  event_type: string;
  payload: Prisma.JsonValue;
}

// Takes unpublished rows and locks them. SKIP LOCKED: a second publisher takes other rows instead of waiting for these.
export function publishBatch(send: (row: OutboxRow) => Promise<void>): Promise<number> {
  return db.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<OutboxRow[]>`SELECT id, aggregate_id, event_type, payload FROM outbox
        WHERE published_at IS NULL ORDER BY id LIMIT 10 FOR UPDATE SKIP LOCKED`;
      for (const row of rows) {
        await send(row); // fails: nothing is marked, and all are sent again later
        await tx.outbox.update({ where: { id: row.id }, data: { published_at: new Date() } });
      }
      return rows.length;
    },
    { timeout: 30_000 },
  );
}

export const wasProcessed = async (consumer: string, messageId: string) =>
  (await db.processed_message.count({ where: { consumer, message_id: messageId } })) > 0;
export const markProcessed = (consumer: string, messageId: string) =>
  db.processed_message.createMany({ data: [{ consumer, message_id: messageId }], skipDuplicates: true });
