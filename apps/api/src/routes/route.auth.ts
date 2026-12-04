import { Router } from "express";
import * as authController from "../controllers/controller.auth.js";
import { requireAuth } from "../middlewares/middleware.auth.js";
import { limits } from "../middlewares/middleware.rate-limit.js";

export const authRouter = Router();

authRouter.post("/register", limits.register, authController.register);
authRouter.post("/login", limits.login, authController.login);
authRouter.post("/refresh", limits.refresh, authController.refresh);
authRouter.post("/logout", authController.logout);
authRouter.get("/me", requireAuth, authController.me);
