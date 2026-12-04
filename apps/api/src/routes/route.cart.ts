import { Router } from "express";
import * as cartController from "../controllers/controller.cart.js";
import { optionalAuth } from "../middlewares/middleware.auth.js";

export const cartRouter = Router();

cartRouter.use(optionalAuth);
cartRouter.get("/", cartController.get);
cartRouter.post("/items", cartController.add);
cartRouter.patch("/items/:sku", cartController.update);
cartRouter.delete("/items/:sku", cartController.remove);
