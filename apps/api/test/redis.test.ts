// The catalog cache and the rate limits, against Redis database 15.
import { randomUUID } from "node:crypto";
import request from "supertest";
import { app } from "../src/app.js";
import { rateLimiting } from "../src/middlewares/middleware.rate-limit.js";
import { db } from "../src/repos/repo.client.js";
import { redis } from "../src/repos/repo.redis.js";
import { cached, invalidateCatalog } from "../src/services/service.cache.js";
import { hit } from "../src/services/service.rate-limit.js";

beforeEach(async () => void (await (await redis())!.flushdb()));
afterAll(async () => {
  rateLimiting.on = false;
  await db.$disconnect();
});

describe("catalog cache", () => {
  it("reads once, then answers from Redis until it is cleared", async () => {
    let reads = 0;
    const load = async () => ({ n: ++reads });
    expect(await cached("x", 60, load)).toEqual({ n: 1 });
    expect(await cached("x", 60, load)).toEqual({ n: 1 });
    await invalidateCatalog();
    expect(await cached("x", 60, load)).toEqual({ n: 2 });
  });

  it("reads once for many requests that miss together", async () => {
    let reads = 0;
    const load = () => new Promise<number>((resolve) => setTimeout(() => resolve(++reads), 50));
    expect(await Promise.all(Array.from({ length: 10 }, () => cached("y", 60, load)))).toEqual(Array(10).fill(1));
  });

  it("does not remember a failure", async () => {
    await expect(cached("z", 60, () => Promise.reject(new Error("db away")))).rejects.toThrow("db away");
    expect(await cached("z", 60, async () => "ok")).toBe("ok");
  });

  it("gives every key an expiry, and one key for the same filters in any order", async () => {
    await request(app).get("/v1/products?color=Navy&color=Sage").expect(200);
    await request(app).get("/v1/products?color=Sage&color=Navy").expect(200);
    const store = (await redis())!;
    const keys = await store.keys("catalog:v*:list:*");
    expect(keys).toHaveLength(1);
    expect(await store.ttl(keys[0]!)).toBeGreaterThan(0);
  });

  it("does not cache availability", async () => {
    const number = (await request(app).get("/v1/products?pageSize=1")).body.items[0].number;
    await (await redis())!.flushdb();
    await request(app).get(`/v1/products/${number}/availability`).expect(200);
    expect(await (await redis())!.keys("*")).toEqual([]);
  });
});

describe("rate limits", () => {
  beforeEach(() => (rateLimiting.on = true));
  const login = (email: string) => request(app).post("/v1/auth/login").send({ email, password: "wrong-password-1" });

  it("counts requests that arrive together", async () => {
    const hits = await Promise.all(Array.from({ length: 20 }, () => hit("t", 5, 60)));
    expect(hits.filter((h) => h?.allowed)).toHaveLength(5);
  });

  it("stops the eleventh guess at one account, whatever the letter case, but not another account", async () => {
    const email = `${randomUUID()}@example.test`;
    for (let i = 0; i < 10; i++) await login(email).expect(401);
    const res = await login(email.toUpperCase());
    expect(res.status).toBe(429);
    expect(res.body.code).toBe("RATE_LIMITED");
    expect(Number(res.headers["retry-after"])).toBeGreaterThan(0);
    await login(`${randomUUID()}@example.test`).expect(401);
  });

  it("does not believe an X-Forwarded-For made up by the caller", async () => {
    const email = `${randomUUID()}@example.test`;
    for (let i = 0; i < 10; i++) await login(email).set("x-forwarded-for", `10.0.0.${i}`).expect(401);
    await login(email).set("x-forwarded-for", "10.0.1.1").expect(429);
  });

  it("keeps no readable email in Redis", async () => {
    await login("someone@example.test");
    const keys = await (await redis())!.keys("rate:*");
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.join()).not.toContain("someone");
  });
});
