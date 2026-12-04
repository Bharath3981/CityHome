// With Redis away the shop must still work.
process.env.REDIS_URL = "redis://localhost:1/15"; // nothing listens there

afterAll(async () => {
  const { db } = await import("../src/repos/repo.client.js");
  await db.$disconnect();
});

describe("without Redis", () => {
  it("still serves the catalog and still lets people try to log in", async () => {
    const { default: request } = await import("supertest");
    const { app } = await import("../src/app.js");
    const { rateLimiting } = await import("../src/middlewares/middleware.rate-limit.js");
    rateLimiting.on = true;
    const res = await request(app).get("/v1/products?pageSize=1").expect(200);
    expect(res.body.items).toHaveLength(1);
    await request(app).post("/v1/auth/login").send({ email: "nobody@example.test", password: "wrong-password-1" }).expect(401);
  });
});
