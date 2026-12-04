// Every route is mounted here, under the version of the API.
import { Router } from "express";
import * as healthController from "../controllers/controller.health.js";
import { authRouter } from "./route.auth.js";
import { cartRouter } from "./route.cart.js";
import { catalogRouter } from "./route.catalog.js";
import { checkoutRouter } from "./route.checkout.js";

export const v1Router = Router();

v1Router.get("/health", healthController.health);
v1Router.get("/health/ready", healthController.ready);
v1Router.use(catalogRouter);
v1Router.use(checkoutRouter);
v1Router.use("/auth", authRouter);
v1Router.use("/cart", cartRouter);
