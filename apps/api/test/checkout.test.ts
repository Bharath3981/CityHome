// Delivery dates, checkout, stock reservation and orders, against real Postgres and DynamoDB Local.
import { randomUUID } from "node:crypto";
import request from "supertest";
import { app } from "../src/app.js";
import * as cartRepo from "../src/repos/repo.cart.js";
import { db } from "../src/repos/repo.client.js";
import { addDays, isSunday, todayIn } from "../src/services/service.date.js";
import { releaseExpired } from "../src/services/service.order.js";

afterAll(async () => {
  await db.$disconnect();
  cartRepo.close();
});

const ZIP = "33321";
let warehouseId = "";
let storeId = "";
beforeAll(async () => {
  warehouseId = (await db.location.findFirstOrThrow({ where: { kind: "WAREHOUSE" } })).id;
  storeId = (await db.location.findFirstOrThrow({ where: { kind: "SHOWROOM" }, orderBy: { name: "asc" } })).id;
});

// A variant of its own for each test, with exactly this much warehouse stock.
let next = 0;
async function stocked(onHand: number) {
  const variants = await db.variant.findMany({ orderBy: { sku: "desc" } });
  const variant = variants[next++]!;
  await db.inventory.updateMany({ where: { variant_id: variant.id }, data: { on_hand: 0 } });
  await db.inventory.update({ where: { location_id_variant_id: { location_id: warehouseId, variant_id: variant.id } }, data: { on_hand: onHand } });
  return variant;
}
const reserved = async (variantId: string) =>
  (await db.inventory.findUniqueOrThrow({ where: { location_id_variant_id: { location_id: warehouseId, variant_id: variantId } } })).reserved;
const booked = async () => (await db.delivery_day.aggregate({ _sum: { booked: true } }))._sum.booked ?? 0;

async function shopper(sku: string, quantity = 1) {
  const cookie = `ch_cart=${randomUUID()}`;
  await request(app).post("/v1/cart/items").set("cookie", cookie).send({ sku, quantity }).expect(200);
  const quote = (await request(app).post("/v1/checkout/quote").set("cookie", cookie).send({ fulfilment: "DELIVERY", postalCode: ZIP }).expect(200)).body;
  const body = {
    fulfilment: "DELIVERY",
    email: "buyer@example.test",
    address: { name: "Test Buyer", line1: "1 Test Street", city: "Sunrise", state: "fl", postalCode: ZIP, phone: "555-010-0000" },
    expectedTotalMinor: quote.totalMinor,
  };
  const buy = (key: string = randomUUID(), changed: object = {}) =>
    request(app).post("/v1/checkout").set("cookie", cookie).set("idempotency-key", key).send({ ...body, ...changed });
  return { cookie, quote, buy };
}

describe("delivery", () => {
  it("gives a date after the lead time that is never a Sunday", async () => {
    const v = await stocked(5);
    const res = await request(app).get(`/v1/delivery/estimate?postalCode=${ZIP}&sku=${v.sku}`).expect(200);
    expect(res.body).toMatchObject({ deliverable: true, feeMinor: 4900 });
    expect(res.body.date >= addDays(todayIn("America/New_York"), 2)).toBe(true);
    expect(isSunday(res.body.date)).toBe(false);
    expect((await request(app).get(`/v1/delivery/estimate?postalCode=99999&sku=${v.sku}`)).body.deliverable).toBe(false);
    expect((await request(app).get(`/v1/delivery/estimate?postalCode=abc&sku=${v.sku}`)).status).toBe(400);
  });

  it("skips a day that is full", async () => {
    const v = await stocked(5);
    const url = `/v1/delivery/estimate?postalCode=${ZIP}&sku=${v.sku}`;
    const first = (await request(app).get(url)).body.date as string;
    const day = new Date(`${first}T00:00:00Z`);
    const key = { warehouse_id_day: { warehouse_id: warehouseId, day } };
    await db.delivery_day.upsert({ where: key, create: { warehouse_id: warehouseId, day, capacity: 1, booked: 1 }, update: { capacity: 1, booked: 1 } });
    expect((await request(app).get(url)).body.date > first).toBe(true);
    await db.delivery_day.delete({ where: key });
  });
});

describe("checkout", () => {
  it("creates an unpaid order with its own amounts, holding stock and a delivery place", async () => {
    const v = await stocked(5);
    const buyer = await shopper(v.sku, 2);
    const subtotal = Number(v.price_minor) * 2;
    expect(buyer.quote).toMatchObject({ subtotalMinor: subtotal, deliveryMinor: 4900, taxMinor: Math.round(subtotal * 0.07) });

    const before = await booked();
    const made = await buyer.buy().expect(201);
    const order = (await request(app).get(`/v1/orders/${made.body.number}`).set("cookie", buyer.cookie).expect(200)).body;
    expect(order).toMatchObject({ status: "PENDING_PAYMENT", totalMinor: buyer.quote.totalMinor, date: buyer.quote.date });
    expect(order.heldUntil).toEqual(expect.any(String));
    expect(await reserved(v.id)).toBe(2);
    expect(await booked()).toBe(before + 1);
  });

  it("lets only one of two buyers have the last item", async () => {
    const v = await stocked(1);
    const [a, b] = [await shopper(v.sku), await shopper(v.sku)];
    const results = await Promise.all([a.buy(), b.buy()]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await reserved(v.id)).toBe(1);
  });

  it("copes with more buyers at once than there are database connections", async () => {
    const v = await stocked(40);
    const buyers = await Promise.all(Array.from({ length: 30 }, () => shopper(v.sku)));
    const results = await Promise.all(buyers.map((b) => b.buy()));
    const made = results.filter((r) => r.status === 201).length;
    // each is either placed, or told that the day or the price changed; none fails with a server error
    expect(results.filter((r) => r.status >= 500)).toEqual([]);
    expect(await reserved(v.id)).toBe(made);
  }, 30_000);

  it("makes one order for one Idempotency-Key, even when sent twice at once", async () => {
    const v = await stocked(5);
    const buyer = await shopper(v.sku);
    const key = randomUUID();
    const [one, two] = await Promise.all([buyer.buy(key), buyer.buy(key)]);
    expect([one.status, two.status]).toEqual([201, 201]);
    expect(one.body).toEqual(two.body);
    expect(await reserved(v.id)).toBe(1);
    expect((await buyer.buy(key, { email: "other@example.test" })).body.code).toBe("KEY_REUSED");
  });

  it("refuses a total the shopper did not see, and keeps nothing", async () => {
    const v = await stocked(5);
    const buyer = await shopper(v.sku);
    const key = randomUUID();
    expect((await buyer.buy(key, { expectedTotalMinor: 1 })).body.code).toBe("PRICE_CHANGED");
    expect(await reserved(v.id)).toBe(0);
    await buyer.buy(key).expect(201); // the failed try did not use up the key
  });

  it("needs a key, an email and a filled cart", async () => {
    const v = await stocked(5);
    const buyer = await shopper(v.sku);
    expect((await request(app).post("/v1/checkout").set("cookie", buyer.cookie).send({})).status).toBe(400);
    expect((await buyer.buy(randomUUID(), { email: undefined })).body.code).toBe("EMAIL_NEEDED");
    const empty = await request(app).post("/v1/checkout/quote").send({ fulfilment: "DELIVERY", postalCode: ZIP });
    expect(empty.body.code).toBe("CART_EMPTY");
  });

  it("takes pickup stock from the showroom, without a fee or a delivery place", async () => {
    const v = await stocked(5);
    await db.inventory.upsert({
      where: { location_id_variant_id: { location_id: storeId, variant_id: v.id } },
      create: { location_id: storeId, variant_id: v.id, on_hand: 1 },
      update: { on_hand: 1 },
    });
    const cookie = `ch_cart=${randomUUID()}`;
    await request(app).post("/v1/cart/items").set("cookie", cookie).send({ sku: v.sku });
    const quote = (await request(app).post("/v1/checkout/quote").set("cookie", cookie).send({ fulfilment: "PICKUP", storeId }).expect(200)).body;
    expect(quote.deliveryMinor).toBe(0);
    const before = await booked();
    await request(app)
      .post("/v1/checkout")
      .set("cookie", cookie)
      .set("idempotency-key", randomUUID())
      .send({ fulfilment: "PICKUP", storeId, email: "buyer@example.test", expectedTotalMinor: quote.totalMinor })
      .expect(201);
    expect(await booked()).toBe(before);
    expect(await reserved(v.id)).toBe(0); // the warehouse is untouched
  });
});

describe("orders", () => {
  it("hides an order from everybody but its buyer", async () => {
    const v = await stocked(5);
    const buyer = await shopper(v.sku);
    const { number } = (await buyer.buy()).body;
    await request(app).get(`/v1/orders/${number}`).expect(404);
    await request(app).get(`/v1/orders/${number}`).set("cookie", `ch_cart=${randomUUID()}`).expect(404);
    await request(app).post(`/v1/orders/${number}/cancel`).expect(404);
  });

  it("gives everything back once when cancelled", async () => {
    const v = await stocked(5);
    const buyer = await shopper(v.sku);
    const before = await booked();
    const { number } = (await buyer.buy()).body;
    const cancel = () => request(app).post(`/v1/orders/${number}/cancel`).set("cookie", buyer.cookie);
    const results = await Promise.all([cancel(), cancel()]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await reserved(v.id)).toBe(0);
    expect(await booked()).toBe(before);
  });

  it("releases an order that was not paid in time, and only then", async () => {
    const v = await stocked(5);
    const buyer = await shopper(v.sku);
    const { number } = (await buyer.buy()).body;
    await releaseExpired(new Date());
    expect(await reserved(v.id)).toBe(1);
    await releaseExpired(new Date(Date.now() + 16 * 60_000));
    expect(await reserved(v.id)).toBe(0);
    expect((await request(app).get(`/v1/orders/${number}`).set("cookie", buyer.cookie)).body.status).toBe("CANCELLED");
  });
});
