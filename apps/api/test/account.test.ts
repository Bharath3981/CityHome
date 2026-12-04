// Accounts and carts, against the test database and a test table in DynamoDB Local.
import { randomUUID } from "node:crypto";
import request from "supertest";
import { app } from "../src/app.js";
import * as cartRepo from "../src/repos/repo.cart.js";
import { db } from "../src/repos/repo.client.js";
import { signAccess } from "../src/services/service.token.js";

afterAll(async () => {
  await db.$disconnect();
  cartRepo.close();
});

const WEB = "http://localhost:3200";
const newPerson = () => ({ name: "Test Shopper", email: `${randomUUID()}@example.test`, password: "correct-horse-1" });

let SKU = "";
let OTHER = "";
let SOLD_OUT = "";
beforeAll(async () => {
  const variants = await db.variant.findMany({ include: { inventory: true }, orderBy: { sku: "asc" } });
  const inStock = variants.filter((v) => v.inventory.some((i) => i.on_hand > 0));
  [SKU, OTHER] = [inStock[0]!.sku, inStock[1]!.sku];
  SOLD_OUT = variants.find((v) => v.inventory.every((i) => i.on_hand === 0))!.sku;
});

const cookies = (res: request.Response) => (res.headers["set-cookie"] ?? []) as unknown as string[];
const cookie = (res: request.Response, name: string) => cookies(res).find((c) => c.startsWith(`${name}=`));

describe("accounts", () => {
  it("registers, knows who is logged in, and sets httpOnly cookies", async () => {
    const person = newPerson();
    const res = await request(app).post("/v1/auth/register").send(person);
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: person.email, role: "CUSTOMER" });
    expect(JSON.stringify(res.body)).not.toContain("password");
    for (const c of cookies(res)) expect(c).toMatch(/HttpOnly/);
    expect(cookie(res, "ch_refresh")).toMatch(/Path=\/api\/v1\/auth/);
    const stored = await db.app_user.findUnique({ where: { email: person.email } });
    expect(stored!.password_hash).not.toContain(person.password);
  });

  it("refuses a second account with the same email, whatever its capitals", async () => {
    const person = newPerson();
    await request(app).post("/v1/auth/register").send(person);
    const res = await request(app).post("/v1/auth/register").send({ ...person, email: person.email.toUpperCase() });
    expect(res.status).toBe(409);
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const person = newPerson();
    await request(app).post("/v1/auth/register").send(person);
    const wrong = await request(app).post("/v1/auth/login").send({ email: person.email, password: "nope-nope-nope" });
    const unknown = await request(app).post("/v1/auth/login").send({ email: "nobody@example.test", password: "nope-nope-nope" });
    expect(wrong.status).toBe(401);
    expect([wrong.body.code, wrong.body.message]).toEqual([unknown.body.code, unknown.body.message]);
  });

  // The test server sees the real paths (/v1/...), so the refresh cookie (path /api/v1/auth) is sent by hand.
  const refreshWith = (token: string) => request(app).post("/v1/auth/refresh").set("cookie", token.split(";")[0]!);

  it("rotates the refresh token, and a reused one cancels the whole login", async () => {
    const first = cookie(await request(app).post("/v1/auth/register").send(newPerson()), "ch_refresh")!;
    const rotated = await refreshWith(first);
    expect(rotated.status).toBe(200);
    const second = cookie(rotated, "ch_refresh")!;
    expect(second.split(";")[0]).not.toBe(first.split(";")[0]);

    expect((await refreshWith(first)).status).toBe(401); // used before: a copy exists
    expect((await refreshWith(second)).status).toBe(401); // so the new one is dead too
  });

  it("ends the login on logout", async () => {
    const token = cookie(await request(app).post("/v1/auth/register").send(newPerson()), "ch_refresh")!;
    expect((await request(app).post("/v1/auth/logout").set("cookie", token.split(";")[0]!)).status).toBe(204);
    expect((await refreshWith(token)).status).toBe(401);
  });

  it("asks for a refresh when the access token has expired, and refuses a false one", async () => {
    const expired = signAccess(randomUUID(), -10);
    const res = await request(app).get("/v1/cart").set("cookie", `ch_access=${expired}`);
    expect([res.status, res.body.code]).toEqual([401, "TOKEN_EXPIRED"]);
    expect((await request(app).get("/v1/cart").set("cookie", "ch_access=forged")).body.code).toBe("NOT_LOGGED_IN");
    expect((await request(app).get("/v1/auth/me")).status).toBe(401);
  });

  it("refuses changing requests from another site", async () => {
    const res = await request(app).post("/v1/cart/items").set("origin", "https://evil.example").send({ sku: SKU });
    expect([res.status, res.body.code]).toEqual([403, "FORBIDDEN_ORIGIN"]);
    expect((await request(app).post("/v1/cart/items").set("origin", WEB).send({ sku: SKU })).status).toBe(200);
  });
});

describe("cart", () => {
  // The cart cookie has path /api (the browser's view), so supertest would not send it back by itself.
  const shopper = () => {
    const header = `ch_cart=${randomUUID()}`;
    return {
      get: (url: string) => request(app).get(url).set("cookie", header),
      post: (url: string) => request(app).post(url).set("cookie", header),
      patch: (url: string) => request(app).patch(url).set("cookie", header),
      delete: (url: string) => request(app).delete(url).set("cookie", header),
    };
  };

  it("is empty without a cookie, and makes one at the first item", async () => {
    const empty = await request(app).get("/v1/cart");
    expect(empty.body).toMatchObject({ lines: [], count: 0 });
    expect(empty.headers["set-cookie"]).toBeUndefined();

    const added = await request(app).post("/v1/cart/items").send({ sku: SKU, quantity: 2 });
    expect(cookie(added, "ch_cart")).toMatch(/HttpOnly/);
    const price = Number((await db.variant.findUnique({ where: { sku: SKU } }))!.price_minor);
    expect(added.body).toMatchObject({ count: 2, subtotalMinor: price * 2 });
  });

  it("takes the price from the catalog and refuses one from the browser", async () => {
    expect((await request(app).post("/v1/cart/items").send({ sku: SKU, price: 1 })).status).toBe(400);
  });

  it("changes and removes lines, within limits", async () => {
    const agent = shopper();
    await agent.post("/v1/cart/items").send({ sku: SKU });
    await agent.post("/v1/cart/items").send({ sku: OTHER });
    expect((await agent.patch(`/v1/cart/items/${SKU}`).send({ quantity: 3 })).body.count).toBe(4);
    expect((await agent.patch(`/v1/cart/items/${SKU}`).send({ quantity: 11 })).status).toBe(400);
    expect((await agent.post("/v1/cart/items").send({ sku: SKU, quantity: 8 })).body.code).toBe("QUANTITY_LIMIT");
    expect((await agent.delete(`/v1/cart/items/${SKU}`)).body.lines.map((l: { sku: string }) => l.sku)).toEqual([OTHER]);
    expect((await agent.post("/v1/cart/items").send({ sku: "NOPE-1" })).status).toBe(404);
    expect((await agent.post("/v1/cart/items").send({ sku: SOLD_OUT })).body.code).toBe("OUT_OF_STOCK");
  });

  it("keeps one guest's cart away from another", async () => {
    const one = shopper();
    await one.post("/v1/cart/items").send({ sku: SKU });
    expect((await one.get("/v1/cart")).body.count).toBe(1);
    expect((await shopper().get("/v1/cart")).body.count).toBe(0);
  });

  it("loses no item when several are added at the same moment", async () => {
    const guest = randomUUID();
    const add = () => request(app).post("/v1/cart/items").set("cookie", `ch_cart=${guest}`).send({ sku: SKU });
    const results = await Promise.all(Array.from({ length: 6 }, add));
    expect(results.map((r) => r.status)).toEqual(Array(6).fill(200));
    expect((await request(app).get("/v1/cart").set("cookie", `ch_cart=${guest}`)).body.count).toBe(6);
  });

  it("moves the guest cart into the account at login, once", async () => {
    const person = newPerson();
    const registered = await request(app).post("/v1/auth/register").send(person);
    const access = cookie(registered, "ch_access")!.split(";")[0]!;
    await request(app).post("/v1/cart/items").set("cookie", access).send({ sku: SKU, quantity: 8 });

    const guest = `ch_cart=${randomUUID()}`;
    await request(app).post("/v1/cart/items").set("cookie", guest).send({ sku: SKU, quantity: 5 });
    await request(app).post("/v1/cart/items").set("cookie", guest).send({ sku: OTHER });

    const login = await request(app).post("/v1/auth/login").set("cookie", guest).send(person);
    expect(cookie(login, "ch_cart")).toMatch(/Expires=Thu, 01 Jan 1970/);
    await request(app).post("/v1/auth/login").set("cookie", guest).send(person); // the same guest cart again

    const cart = (await request(app).get("/v1/cart").set("cookie", cookie(login, "ch_access")!.split(";")[0]!)).body;
    expect(Object.fromEntries(cart.lines.map((l: { sku: string; quantity: number }) => [l.sku, l.quantity]))).toEqual({ [SKU]: 10, [OTHER]: 1 });
  });
});
