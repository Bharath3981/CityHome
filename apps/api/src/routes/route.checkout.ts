import { Router } from "express";
import * as checkoutController from "../controllers/controller.checkout.js";
import * as paymentController from "../controllers/controller.payment.js";
import { optionalAuth, requireAuth } from "../middlewares/middleware.auth.js";
import { limits } from "../middlewares/middleware.rate-limit.js";

export const checkoutRouter = Router();

checkoutRouter.get("/delivery/estimate", checkoutController.estimate);
checkoutRouter.get("/stores", checkoutController.stores);
checkoutRouter.get("/showrooms", checkoutController.showrooms);
checkoutRouter.post("/checkout/quote", optionalAuth, limits.quote, checkoutController.quote);
checkoutRouter.post("/checkout", optionalAuth, limits.checkout, checkoutController.checkout);
checkoutRouter.get("/orders", requireAuth, checkoutController.listOrders);
checkoutRouter.get("/orders/:number", optionalAuth, checkoutController.getOrder);
checkoutRouter.post("/orders/:number/cancel", optionalAuth, checkoutController.cancelOrder);
checkoutRouter.post("/orders/:number/pay", optionalAuth, limits.pay, paymentController.start);
