import { Router } from "express";
import * as shopperController from "../controllers/controller.shopper.js";
import { optionalAuth, requireAuth } from "../middlewares/middleware.auth.js";
import { limits } from "../middlewares/middleware.rate-limit.js";

export const shopperRouter = Router();

shopperRouter.get("/products/:number/reviews", shopperController.reviews);
shopperRouter.post("/products/:number/reviews", requireAuth, limits.write, shopperController.addReview);
shopperRouter.get("/wishlist", requireAuth, shopperController.wishlist);
shopperRouter.put("/wishlist/:sku", requireAuth, shopperController.addWish);
shopperRouter.delete("/wishlist/:sku", requireAuth, shopperController.removeWish);
shopperRouter.post("/orders/:number/returns", optionalAuth, limits.write, shopperController.requestReturn);
