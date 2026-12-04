// Staff work, returns, reviews, wishlist and catalog editing, with a fake payment gateway.
import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import request from "supertest";
import { replaceGateway, type PaymentGateway } from "../src/adapters/adapter.payment.js";
import { app } from "../src/app.js";
import * as cartRepo from "../src/repos/repo.cart.js";
import { db } from "../src/repos/repo.client.js";
import { adminRoutes } from "../src/routes/route.admin.js";
import { signAccess } from "../src/services/service.token.js";

const refunds: { amountMinor?: number; key?: string }[] = [];
const fake: PaymentGateway = {
  publishableKey: "pk_test_fake",
  createIntent: async ({ orderId }) => ({ id: `pi_${orderId}`, clientSecret: "s" }),
  getIntent: async (id) => ({ id, clientSecret: "s" }),
  cancelIntent: async () => {},
  async refund(_intent, part) {
    refunds.push(part ?? {});
    return { id: `re_${part?.key ?? randomUUID()}` };
  },
};

const people = {} as Record<"customer" | "other" | "staff" | "manager", { id: string; cookie: string }>;
beforeAll(async () => {
  replaceGateway(fake);
  for (const [key, role] of [["customer", "CUSTOMER"], ["other", "CUSTOMER"], ["staff", "STAFF"], ["manager", "MANAGER"]] as const) {
    const user = await db.app_user.create({ data: { email: `${randomUUID()}@example.test`, name: "Test Person", role } });
    people[key] = { id: user.id, cookie: `ch_access=${signAccess(user.id)}` };
  }
});
afterAll(async () => {
  replaceGateway(null);
  await db.$disconnect();
  cartRepo.close();
});

type Who = keyof typeof people;
const as = (who: Who) => ({
  get: (url: string) => request(app).get(`/v1${url}`).set("cookie", people[who].cookie),
  post: (url: string, body?: object) => request(app).post(`/v1${url}`).set("cookie", people[who].cookie).send(body),
  put: (url: string, body?: object) => request(app).put(`/v1${url}`).set("cookie", people[who].cookie).send(body),
  patch: (url: string, body?: object) => request(app).patch(`/v1${url}`).set("cookie", people[who].cookie).send(body),
  delete: (url: string) => request(app).delete(`/v1${url}`).set("cookie", people[who].cookie),
});

let next = 8; // variants of its own: payment.test starts at 20, checkout.test counts from the end
async function variantWithStock(onHand = 10) {
  const warehouse = await db.location.findFirstOrThrow({ where: { kind: "WAREHOUSE" } });
  const variant = (await db.variant.findMany({ orderBy: { sku: "asc" }, include: { product: true } }))[next++]!;
  const key = { location_id_variant_id: { location_id: warehouse.id, variant_id: variant.id } };
  await db.inventory.upsert({ where: key, create: { location_id: warehouse.id, variant_id: variant.id, on_hand: onHand }, update: { on_hand: onHand, reserved: 0 } });
  return { sku: variant.sku, number: Number(variant.product.number), warehouse: warehouse.id, stock: () => db.inventory.findUniqueOrThrow({ where: key }) };
}

// A paid order of two pieces by the customer.
async function paidOrder() {
  const v = await variantWithStock();
  await as("customer").post("/cart/items", { sku: v.sku, quantity: 2 }).expect(200);
  const quote = (await as("customer").post("/checkout/quote", { fulfilment: "DELIVERY", postalCode: "33321" })).body;
  const { number } = (
    await as("customer")
      .post("/checkout", { fulfilment: "DELIVERY", expectedTotalMinor: quote.totalMinor, address: { name: "Test Buyer", line1: "1 Test Street", city: "Sunrise", state: "FL", postalCode: "33321", phone: "555-010-0000" } })
      .set("idempotency-key", randomUUID())
      .expect(201)
  ).body;
  await as("customer").post(`/orders/${number}/pay`).expect(200);
  const row = await db.customer_order.findUniqueOrThrow({ where: { number } });
  const payload = JSON.stringify({ id: `evt_${randomUUID()}`, object: "event", type: "payment_intent.succeeded", data: { object: { id: `pi_${row.id}`, object: "payment_intent", amount_received: Number(row.total_minor), metadata: { order_id: row.id } } } });
  const signature = new Stripe("sk_test_unused").webhooks.generateTestHeaderString({ payload, secret: process.env.STRIPE_WEBHOOK_SECRET! });
  await request(app).post("/v1/webhooks/stripe").set("content-type", "application/json").set("stripe-signature", signature).send(payload).expect(200);
  return { ...v, number: number as number, product: v.number, id: row.id, total: Number(row.total_minor), tax: Number(row.tax_minor), subtotal: Number(row.subtotal_minor) };
}

describe("permissions", () => {
  const url = (path: string) => `/v1/admin${path.replace(":number", "1").replace(":id", randomUUID()).replace(":sku", "NONE")}`;

  it("every staff route refuses guests and customers", async () => {
    for (const [method, path] of adminRoutes) {
      expect([method, path, (await request(app)[method](url(path))).status]).toEqual([method, path, 401]);
      expect([method, path, (await request(app)[method](url(path)).set("cookie", people.customer.cookie)).status]).toEqual([method, path, 403]);
    }
  });

  it("staff cannot do what only a manager may", async () => {
    for (const [method, path, permission] of adminRoutes) {
      if (["orders:read", "orders:fulfil", "reviews:moderate"].includes(permission)) continue;
      expect([path, (await request(app)[method](url(path)).set("cookie", people.staff.cookie)).status]).toEqual([path, 403]);
    }
  });

  it("taking a role away works at once", async () => {
    await as("staff").get("/admin/orders").expect(200);
    await db.app_user.update({ where: { id: people.staff.id }, data: { role: "CUSTOMER" } });
    await as("staff").get("/admin/orders").expect(403);
    await db.app_user.update({ where: { id: people.staff.id }, data: { role: "STAFF" } });
  });
});

describe("fulfilment, returns and reviews", () => {
  it("ships in parts, delivers, takes a return and refunds it once", async () => {
    const o = await paidOrder();
    const review = { rating: 5, body: "A lovely piece of furniture." };
    await as("customer").post(`/products/${o.product}/reviews`, review).expect(403); // not delivered yet

    await as("staff").post(`/admin/orders/${o.number}/shipments`, { items: [{ sku: o.sku, quantity: 1 }] }).expect(409); // not prepared
    await as("staff").post(`/admin/orders/${o.number}/prepare`).expect(200);
    let res = await as("staff").post(`/admin/orders/${o.number}/shipments`, { items: [{ sku: o.sku, quantity: 1 }] }).expect(200);
    expect(res.body.status).toBe("PARTIALLY_SHIPPED");
    await as("staff").post(`/admin/orders/${o.number}/shipments`, { items: [{ sku: o.sku, quantity: 2 }] }).expect(409); // only 1 left
    res = await as("staff").post(`/admin/orders/${o.number}/shipments`, { items: [{ sku: o.sku, quantity: 1 }] }).expect(200);
    expect(res.body.status).toBe("SHIPPED");
    await as("manager").post(`/admin/orders/${o.number}/cancel`).expect(409); // it has left
    await as("customer").post(`/orders/${o.number}/returns`, { sku: o.sku, quantity: 1, reason: "Too big" }).expect(409); // not delivered

    await as("staff").post(`/admin/shipments/${res.body.shipments[0].id}/delivered`).expect(200);
    res = await as("staff").post(`/admin/shipments/${res.body.shipments[1].id}/delivered`).expect(200);
    expect(res.body.status).toBe("DELIVERED");

    // two requests for both pieces at the same moment: only one gets them
    const body = { sku: o.sku, quantity: 2, reason: "Too big" };
    const both = await Promise.all([as("customer").post(`/orders/${o.number}/returns`, body), as("customer").post(`/orders/${o.number}/returns`, body)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    await as("other").post(`/orders/${o.number}/returns`, body).expect(404); // not their order

    const { id } = (await db.return_request.findFirstOrThrow({ where: { order_item: { order_id: o.id } } }));
    await as("manager").post(`/admin/returns/${id}/refund`).expect(409); // not received yet
    await as("manager").post(`/admin/returns/${id}/approve`).expect(200);
    const before = (await o.stock()).on_hand;
    await as("staff").post(`/admin/returns/${id}/receive`, { restock: true }).expect(200);
    expect((await o.stock()).on_hand).toBe(before + 2);
    refunds.length = 0;
    const twice = await Promise.all([as("manager").post(`/admin/returns/${id}/refund`), as("manager").post(`/admin/returns/${id}/refund`)]);
    expect(twice.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(refunds).toEqual([{ amountMinor: o.subtotal + o.tax, key: `return-${id}` }]); // goods and tax, not delivery
    const payment = await db.payment.findFirstOrThrow({ where: { order_id: o.id } });
    expect(Number(payment.refunded_minor)).toBe(o.subtotal + o.tax);

    await as("customer").post(`/products/${o.product}/reviews`, review).expect(201);
    await as("customer").post(`/products/${o.product}/reviews`, review).expect(409);
    expect((await request(app).get(`/v1/products/${o.product}/reviews`)).body.count).toBe(0); // waits for a check
    const pending = (await as("staff").get("/admin/reviews")).body.reviews.find((r: { productNumber: number }) => r.productNumber === o.product);
    await as("staff").post(`/admin/reviews/${pending.id}/approve`).expect(204);
    const shown = (await request(app).get(`/v1/products/${o.product}/reviews`)).body;
    expect(shown).toMatchObject({ count: 1, average: 5 });
    expect(shown.reviews[0].author).toBe("Test"); // first name only

    const events = (await db.outbox.findMany({ where: { aggregate_id: o.id } })).map((e) => e.event_type);
    expect(events).toEqual(expect.arrayContaining(["order.shipped", "order.delivered", "return.refunded"]));
  });

  it("cancels a paid order: full refund, goods back, audit written", async () => {
    const o = await paidOrder();
    expect((await o.stock()).on_hand).toBe(8);
    await as("staff").post(`/admin/orders/${o.number}/cancel`).expect(403);
    refunds.length = 0;
    const res = await as("manager").post(`/admin/orders/${o.number}/cancel`).expect(200);
    expect(res.body).toMatchObject({ status: "CANCELLED", refundedMinor: o.total });
    expect(refunds).toEqual([{ amountMinor: o.total, key: `cancel-${o.id}` }]);
    expect((await o.stock()).on_hand).toBe(10);
    await as("manager").post(`/admin/orders/${o.number}/cancel`).expect(409);
    const log = (await as("manager").get("/admin/audit").expect(200)).body.entries;
    expect(log[0]).toMatchObject({ action: "order.cancel", entityId: String(o.number) });
  });
});

describe("wishlist", () => {
  it("keeps each item once, per person", async () => {
    const v = await variantWithStock();
    await as("customer").put(`/wishlist/${v.sku}`).expect(200);
    expect((await as("customer").put(`/wishlist/${v.sku}`)).body.items).toHaveLength(1);
    expect((await as("other").get("/wishlist")).body.items).toEqual([]);
    expect((await as("customer").delete(`/wishlist/${v.sku}`)).body.items).toEqual([]);
    await as("customer").put("/wishlist/NOPE").expect(404);
  });
});

describe("catalog editing", () => {
  it("shows a new price at once, although the page is cached", async () => {
    const v = await variantWithStock();
    const price = async () => (await request(app).get(`/v1/products/${v.number}`)).body.variants.find((x: { sku: string }) => x.sku === v.sku).priceMinor;
    const old = await price();
    await as("manager").patch(`/admin/variants/${v.sku}`, { priceMinor: old + 100, compareAtMinor: null }).expect(204);
    expect(await price()).toBe(old + 100);
    await as("manager").patch(`/admin/variants/${v.sku}`, { compareAtMinor: 1 }).expect(400);
  });

  it("will not set stock below what buyers hold", async () => {
    const v = await variantWithStock();
    await db.inventory.updateMany({ where: { location_id: v.warehouse, variant: { sku: v.sku } }, data: { reserved: 3 } });
    await as("manager").put(`/admin/variants/${v.sku}/stock`, { locationId: v.warehouse, onHand: 2 }).expect(409);
    await as("manager").put(`/admin/variants/${v.sku}/stock`, { locationId: v.warehouse, onHand: 3 }).expect(204);
    // give the hold back: the other test files use the same database
    await db.inventory.updateMany({ where: { location_id: v.warehouse, variant: { sku: v.sku } }, data: { reserved: 0 } });
  });

  it("imports a CSV all or nothing, and checks it first", async () => {
    const [a, b] = [await variantWithStock(), await variantWithStock()];
    const send = (csv: string, dryRun: boolean) => as("manager").post(`/admin/imports?dryRun=${dryRun}`).set("content-type", "text/csv").send(csv);
    const head = "sku,price_minor,compare_at_minor,on_hand\n";
    const bad = (await send(`${head}${a.sku},,,7\nNOPE,1,,\n`, false).expect(200)).body;
    expect(bad).toMatchObject({ applied: false, errors: [{ line: 3 }] });
    expect((await a.stock()).on_hand).toBe(10);
    expect((await send(`${head}${a.sku},,,7\n`, true)).body).toMatchObject({ applied: false, errors: [] });
    expect((await a.stock()).on_hand).toBe(10);
    expect((await send(`\uFEFF${head}${a.sku},,,7\r\n${b.sku},,,4\r\n`, false)).body).toMatchObject({ applied: true, rows: 2 });
    expect([(await a.stock()).on_hand, (await b.stock()).on_hand]).toEqual([7, 4]);
  });
});
