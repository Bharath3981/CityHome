// Every route is mounted here, under the version of the API.
import { Router } from "express";
import * as healthController from "../controllers/controller.health.js";
import * as vitalsController from "../controllers/controller.vitals.js";
import { limits } from "../middlewares/middleware.rate-limit.js";
import { adminRouter } from "./route.admin.js";
import { authRouter } from "./route.auth.js";
import { cartRouter } from "./route.cart.js";
import { catalogRouter } from "./route.catalog.js";
import { checkoutRouter } from "./route.checkout.js";
import { shopperRouter } from "./route.shopper.js";

export const v1Router = Router();

v1Router.get("/health", healthController.health);
v1Router.get("/health/ready", healthController.ready);
v1Router.post("/vitals", limits.vitals, vitalsController.record);
v1Router.use(catalogRouter);
v1Router.use(checkoutRouter);
v1Router.use(shopperRouter);
v1Router.use("/admin", adminRouter);
v1Router.use("/auth", authRouter);
v1Router.use("/cart", cartRouter);
