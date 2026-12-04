// Fed by the queue. Only the messages that failed go back to it; after 5 tries SQS moves them to the dead-letter queue.
import { loadSecrets, once } from "./secrets.js";

export interface QueueEvent {
  Records: { messageId: string; body: string }[];
}

const ready = once(async () => {
  await loadSecrets();
  const { orderEmail } = await import("../jobs/job.order-email.js");
  const { sesMailer } = await import("../adapters/adapter.ses.js");
  const from = process.env.MAIL_FROM;
  if (!from) throw new Error("MAIL_FROM is not set");
  const send = sesMailer(from);
  return (body: string) => orderEmail(body, send);
});

export async function handler(event: QueueEvent) {
  const handle = await ready();
  const batchItemFailures: { itemIdentifier: string }[] = [];
  // one after another: two copies of one message must not both pass the "already done?" check
  for (const record of event.Records) {
    try {
      await handle(record.body);
    } catch (error) {
      console.error(JSON.stringify({ msg: "message not handled", messageId: record.messageId, error: String(error) }));
      batchItemFailures.push({ itemIdentifier: record.messageId });
    }
  }
  return { batchItemFailures };
}
