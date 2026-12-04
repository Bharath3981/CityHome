import request from "supertest";
import { app } from "../src/app.js";
import { pageOf } from "../src/controllers/controller.vitals.js";

it("accepts a measurement and refuses anything else", async () => {
  const send = (body: object) => request(app).post("/v1/vitals").send(body);
  await send({ name: "LCP", value: 1234.5, rating: "good", path: "/cart" }).expect(204);
  await send({ name: "LCP", value: -1, path: "/cart" }).expect(400);
  await send({ name: "LCP", value: 1, path: "/cart?email=a@b.test" }).expect(400);
});

it("groups pages", () => {
  expect(pageOf("/orders/17")).toBe("/orders/:n");
  expect(pageOf("/admin/orders/17")).toBe("/admin/orders/:n");
  expect(pageOf("/product/3/some-sofa")).toBe("/product/:n");
});
