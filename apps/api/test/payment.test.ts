// Payments with a fake gateway and correctly signed webhooks. Nothing leaves this computer.
import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import request from "supertest";
import { replaceGateway, type PaymentGateway } from "../src/adapters/adapter.payment.js";
import { app } from "../src/app.js";
import * as cartRepo from "../src/repos/repo.cart.js";
import { db } from "../src/repos/repo.client.js";
import { releaseExpired } from "../src/services/service.order.js";

const created: { amountMinor: number }[] = [];
const refunds: string[] = [];
const cancelled: string[] = [];
let cancelFails = false;
const fake: PaymentGateway = {
  publishableKey: "pk_test_fake",
  async createIntent(input) {
    created.push(input);
    const id = `pi_${input.orderId}`;
    return { id, clientSecret: `${id}_secret_x` };
  },
  getIntent: async (id) => ({ id, clientSecret: `${id}_secret_x` }),
  async cancelIntent(id) {
    if (cancelFails) throw new Error("already succeeded");
    cancelled.push(id);
  },
  async refund(intentId) {
    refunds.push(intentId);
    return { id: `re_${intentId}` };
  },
};

beforeAll(() => replaceGateway(fake));
beforeEach(() => {
  cancelFails = false;
});
afterAll(async () => {
  replaceGateway(null);
  await db.$disconnect();
  cartRepo.close();
});

let next = 20; // variants of its own, away from the other test files
async function order() {
  const warehouse = await db.location.findFirstOrThrow({ where: { kind: "WAREHOUSE" } });
  const variant = (await db.variant.findMany({ orderBy: { sku: "asc" } }))[next++]!;
  const stockKey = { location_id_variant_id: { location_id: warehouse.id, variant_id: variant.id } };
  await db.inventory.update({ where: stockKey, data: { on_hand: 5 } });
  const cookie = `ch_cart=${randomUUID()}`;
  await request(app).post("/v1/cart/items").set("cookie", cookie).send({ sku: variant.sku, quantity: 2 }).expect(200);
  const quote = (await request(app).post("/v1/checkout/quote").set("cookie", cookie).send({ fulfilment: "DELIVERY", postalCode: "33321" })).body;
  const { number } = (
    await request(app)
      .post("/v1/checkout")
      .set("cookie", cookie)
      .set("idempotency-key", randomUUID())
      .send({
        fulfilment: "DELIVERY",
        email: "buyer@example.test",
        expectedTotalMinor: quote.totalMinor,
        address: { name: "Test Buyer", line1: "1 Test Street", city: "Sunrise", state: "FL", postalCode: "33321", phone: "555-010-0000" },
      })
      .expect(201)
  ).body;
  const row = await db.customer_order.findUniqueOrThrow({ where: { number } });
  return {
    cookie,
    number: number as number,
    id: row.id,
    total: Number(row.total_minor),
    stock: () => db.inventory.findUniqueOrThrow({ where: stockKey }),
    status: async () => (await db.customer_order.findUniqueOrThrow({ where: { number } })).status,
    pay: () => request(app).post(`/v1/orders/${number}/pay`).set("cookie", cookie),
  };
}
type Order = Awaited<ReturnType<typeof order>>;

function send(type: string, o: Order, { amount = o.total, eventId = `evt_${randomUUID()}`, secret = process.env.STRIPE_WEBHOOK_SECRET! } = {}) {
  const payload = JSON.stringify({
    id: eventId,
    object: "event",
    type,
    data: { object: { id: `pi_${o.id}`, object: "payment_intent", amount_received: amount, metadata: { order_id: o.id }, payment_method_types: ["card"] } },
  });
  const signature = new Stripe("sk_test_unused").webhooks.generateTestHeaderString({ payload, secret });
  return request(app).post("/v1/webhooks/stripe").set("content-type", "application/json").set("stripe-signature", signature).send(payload);
}

it("starts one payment for the order's own total, only for its buyer", async () => {
  const o = await order();
  const before = created.length;
  const first = (await o.pay().expect(200)).body;
  expect(first).toMatchObject({ publishableKey: "pk_test_fake", clientSecret: `pi_${o.id}_secret_x` });
  expect((await o.pay()).body).toEqual(first);
  expect(created.slice(before)).toEqual([expect.objectContaining({ amountMinor: o.total })]);
  await request(app).post(`/v1/orders/${o.number}/pay`).expect(404);
});

it("confirms once for a signed event: stock sold, cart emptied, event for later recorded", async () => {
  const o = await order();
  await o.pay();
  const eventId = `evt_${randomUUID()}`;
  await send("payment_intent.succeeded", o, { eventId }).expect(200);
  await send("payment_intent.succeeded", o, { eventId }).expect(200); // the same event again
  await send("payment_intent.succeeded", o).expect(200); // another event about the same payment
  expect(await o.status()).toBe("CONFIRMED");
  expect(await o.stock()).toMatchObject({ on_hand: 3, reserved: 0 });
  expect(await db.outbox.count({ where: { aggregate_id: o.id, event_type: "order.confirmed" } })).toBe(1);
  expect((await request(app).get("/v1/cart").set("cookie", o.cookie)).body.count).toBe(0);
  expect(refunds).not.toContain(`pi_${o.id}`);

  await send("payment_intent.payment_failed", o).expect(200); // late, out of order
  expect((await db.payment.findFirstOrThrow({ where: { order_id: o.id } })).status).toBe("SUCCEEDED");
  await request(app).post(`/v1/orders/${o.number}/cancel`).set("cookie", o.cookie).expect(409);
  await o.pay().expect(409);
});

it("refuses a false signature and a wrong amount", async () => {
  const o = await order();
  await o.pay();
  expect((await send("payment_intent.succeeded", o, { secret: "whsec_somebody_else" })).body.code).toBe("BAD_SIGNATURE");
  await send("payment_intent.succeeded", o, { amount: 1 }).expect(200);
  expect(await o.status()).toBe("PENDING_PAYMENT");
});

it("keeps the order waiting after a declined card", async () => {
  const o = await order();
  await o.pay();
  await send("payment_intent.payment_failed", o).expect(200);
  expect(await o.status()).toBe("PENDING_PAYMENT");
  await o.pay().expect(200);
});

it("refunds money that arrives after the order was cancelled, once", async () => {
  const o = await order();
  await o.pay();
  await request(app).post(`/v1/orders/${o.number}/cancel`).set("cookie", o.cookie).expect(200);
  expect(cancelled).toContain(`pi_${o.id}`);
  await send("payment_intent.succeeded", o).expect(200);
  await send("payment_intent.succeeded", o).expect(200);
  expect(refunds.filter((r) => r === `pi_${o.id}`)).toHaveLength(1);
  const payment = await db.payment.findFirstOrThrow({ where: { order_id: o.id }, include: { refund: true } });
  expect(Number(payment.refunded_minor)).toBe(o.total);
  expect(payment.refund).toHaveLength(1);
  expect(await o.stock()).toMatchObject({ on_hand: 5, reserved: 0 });
});

it("does not release an order whose payment can no longer be cancelled", async () => {
  const o = await order();
  await o.pay();
  cancelFails = true;
  await releaseExpired(new Date(Date.now() + 16 * 60_000));
  expect(await o.status()).toBe("PENDING_PAYMENT");
});

it("says so when no keys are set", async () => {
  const o = await order();
  replaceGateway(null);
  expect((await o.pay()).body.code).toBe("PAYMENTS_NOT_CONFIGURED");
  replaceGateway(fake);
});
