// Outbox, queue, retries and emails, against real Postgres and ElasticMQ. Each run uses new queues.
import { randomUUID } from "node:crypto";
import type { Mail } from "../src/adapters/adapter.mail.js";
import { closeQueues, MAX_RECEIVES, openQueue, type Queue } from "../src/adapters/adapter.queue.js";
import { backoffSeconds, consume } from "../src/jobs/job.consume.js";
import { orderEmail } from "../src/jobs/job.order-email.js";
import { publishOutbox } from "../src/jobs/job.publish.js";
import { db } from "../src/repos/repo.client.js";

const log = { error: () => undefined };
let queue: Queue;
beforeAll(async () => {
  queue = await openQueue(`test-${randomUUID().slice(0, 8)}`);
});
afterAll(async () => {
  await db.$disconnect();
  closeQueues();
});

async function confirmedEvent() {
  await db.outbox.deleteMany();
  const location = await db.location.findFirstOrThrow({ where: { kind: "WAREHOUSE" } });
  const order = await db.customer_order.create({
    data: { email: "buyer@example.test", fulfilment: "PICKUP", location_id: location.id, promised_date: new Date("2026-12-10"), subtotal_minor: 1000, total_minor: 1000, status: "CONFIRMED" },
  });
  const row = await db.outbox.create({ data: { aggregate_id: order.id, event_type: "order.confirmed", payload: {} } });
  return { order, body: JSON.stringify({ id: String(row.id), type: "order.confirmed", orderId: order.id }) };
}

it("publishes each outbox row once, also with two publishers at the same moment", async () => {
  const { body } = await confirmedEvent();
  const counts = await Promise.all([publishOutbox(queue), publishOutbox(queue)]);
  expect(counts[0]! + counts[1]!).toBe(1);
  const received = await queue.receive(2);
  expect(received.map((m) => m.body)).toEqual([body]);
  await queue.done(received[0]!.receipt);
  expect(await publishOutbox(queue)).toBe(0);
});

it("sends one email, however often the message arrives", async () => {
  const { order, body } = await confirmedEvent();
  const sent: Mail[] = [];
  const handle = (b: string) => orderEmail(b, async (m) => void sent.push(m));
  await queue.send(body);
  await queue.send(body);
  let handled = 0;
  while (handled < 2) handled += await consume(queue, handle, log, 2);
  await handle(body);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ to: "buyer@example.test", subject: `Order ${order.number} is confirmed` });
});

it("tries again after a failure, and does not forget the email", async () => {
  const { body } = await confirmedEvent();
  const sent: Mail[] = [];
  let failures = 2;
  const handle = (b: string) =>
    orderEmail(b, async (m) => {
      if (failures-- > 0) throw new Error("mail server down");
      sent.push(m);
    });
  await queue.send(body);
  for (let i = 0; i < 3; i++) await consume(queue, handle, log, 2, () => 0);
  expect(sent).toHaveLength(1);
  expect(await queue.receive(0)).toEqual([]);
});

it("moves a message that never works to the dead-letter queue", async () => {
  await queue.send("not json");
  const handle = (b: string) => orderEmail(b, async () => undefined);
  for (let i = 0; i < MAX_RECEIVES; i++) expect(await consume(queue, handle, log, 2, () => 0)).toBe(1);
  expect(await consume(queue, handle, log, 1, () => 0)).toBe(0);
  expect((await queue.receiveDead(2)).map((m) => m.body)).toEqual(["not json"]);
}, 20_000);

it("waits longer after each failure, up to five minutes", () => {
  expect([1, 2, 3].map((n) => backoffSeconds(n, 1))).toEqual([5, 10, 20]);
  expect(backoffSeconds(20, 1)).toBe(300);
});
