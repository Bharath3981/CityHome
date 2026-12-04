import request from "supertest";
import { app } from "../src/app.js";

describe("GET /v1/health", () => {
  it("answers ok and is not cached", async () => {
    const res = await request(app).get("/v1/health");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "ok", service: "cityhome-api" });
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("returns a request id, keeping a safe one it was given", async () => {
    const res = await request(app).get("/v1/health").set("x-request-id", "gateway-12345678");
    expect(res.headers["x-request-id"]).toBe("gateway-12345678");
  });

  it("replaces an unsafe request id", async () => {
    const res = await request(app).get("/v1/health").set("x-request-id", "<script>");
    expect(res.headers["x-request-id"]).not.toBe("<script>");
  });
});

describe("errors", () => {
  it("uses one error shape for an unknown endpoint", async () => {
    const res = await request(app).get("/v1/nothing");
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ code: "NOT_FOUND", requestId: res.headers["x-request-id"] });
  });

  it("answers 400, not 500, to a broken JSON body", async () => {
    const res = await request(app).post("/v1/health").set("content-type", "application/json").send("{oops");
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("BAD_REQUEST");
  });
});
