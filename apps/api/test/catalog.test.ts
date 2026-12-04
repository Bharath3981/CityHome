// The catalog endpoints, against the demo catalog in the test database.
import request from "supertest";
import { app } from "../src/app.js";
import { db } from "../src/repos/repo.client.js";
import { invalidateCatalog } from "../src/services/service.cache.js";

afterAll(() => db.$disconnect());

const get = (url: string) => request(app).get(url);

describe("categories", () => {
  it("are a tree", async () => {
    const res = await get("/v1/categories");
    expect(res.status).toBe(200);
    const furniture = res.body.categories.find((c: { slug: string }) => c.slug === "furniture");
    expect(furniture.children.map((c: { slug: string }) => c.slug)).toContain("sofas");
  });
});

describe("product list", () => {
  it("includes the products of sub-categories", async () => {
    const parent = await get("/v1/products?category=furniture&pageSize=48");
    const child = await get("/v1/products?category=sofas&pageSize=48");
    expect(child.body.total).toBeGreaterThan(0);
    expect(parent.body.total).toBeGreaterThan(child.body.total);
  });

  it("filters by color and price on the same variant", async () => {
    const res = await get("/v1/products?color=Navy&maxPrice=100000&pageSize=48");
    expect(res.body.items.length).toBeGreaterThan(0);
    for (const item of res.body.items) {
      expect(item.priceMinor).toBeLessThanOrEqual(100000);
      expect(item.colors.map((c: { name: string }) => c.name)).toContain("Navy");
    }
  });

  it("sorts by price", async () => {
    const prices = (await get("/v1/products?sort=price_asc&pageSize=48")).body.items.map((i: { priceMinor: number }) => i.priceMinor);
    expect(prices).toEqual([...prices].sort((a: number, b: number) => a - b));
  });

  it("pages without repeating a product", async () => {
    const first = await get("/v1/products?pageSize=5&page=1");
    const second = await get("/v1/products?pageSize=5&page=2");
    const numbers = [...first.body.items, ...second.body.items].map((i: { number: number }) => i.number);
    expect(new Set(numbers).size).toBe(10);
    expect(first.body.total).toBe(second.body.total);
  });

  it("shows only reduced products as deals", async () => {
    const res = await get("/v1/products?deals=true&pageSize=48");
    expect(res.body.items.length).toBeGreaterThan(0);
    for (const item of res.body.items) expect(item.compareAtMinor).toBeGreaterThan(item.priceMinor);
  });

  it("treats a hostile value as text, not as SQL", async () => {
    const res = await get(`/v1/products?color=${encodeURIComponent("x'; DROP TABLE product; --")}`);
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(await db.product.count()).toBeGreaterThan(0);
  });

  it("refuses wrong values and unknown categories", async () => {
    expect((await get("/v1/products?pageSize=5000")).body.code).toBe("VALIDATION_ERROR");
    expect((await get("/v1/products?sort=random")).status).toBe(400);
    expect((await get("/v1/products?category=nope")).status).toBe(404);
  });
});

describe("product", () => {
  const first = async () => (await get("/v1/products?category=sofas")).body.items[0];

  it("has variants, breadcrumbs and specifications", async () => {
    const card = await first();
    const res = await get(`/v1/products/${card.number}`);
    expect(res.body.breadcrumbs.map((b: { slug: string }) => b.slug)).toEqual(["furniture", "sofas"]);
    expect(res.body.variants.length).toBeGreaterThan(1);
    expect(res.body.variants[0].image.alt).toContain(res.body.name);
    expect(res.body.specs.Material).toBeDefined();
  });

  it("tells availability without the stock number, and is not cached", async () => {
    const res = await get(`/v1/products/${(await first()).number}/availability`);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(Object.keys(res.body.variants[0]).sort()).toEqual(["available", "lowStock", "sku"]);
  });

  it("hides a product that is not published", async () => {
    const card = await first();
    await db.product.update({ where: { number: card.number }, data: { status: "DRAFT" } });
    await invalidateCatalog(); // whoever changes the catalog clears the cache
    try {
      expect((await get(`/v1/products/${card.number}`)).status).toBe(404);
    } finally {
      await db.product.update({ where: { number: card.number }, data: { status: "PUBLISHED" } });
      await invalidateCatalog();
    }
  });

  it("answers 404 and 400 correctly", async () => {
    expect((await get("/v1/products/999999")).status).toBe(404);
    expect((await get("/v1/products/abc")).status).toBe(400);
  });
});

describe("readiness", () => {
  it("is ready when the database answers", async () => {
    expect((await get("/v1/health/ready")).body).toEqual({ status: "ready" });
  });
});
