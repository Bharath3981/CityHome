import { Router } from "express";
import * as authController from "../controllers/controller.auth.js";
import { requireAuth } from "../middlewares/middleware.auth.js";

export const authRouter = Router();

authRouter.post("/register", authController.register);
authRouter.post("/login", authController.login);
authRouter.post("/refresh", authController.refresh);
authRouter.post("/logout", authController.logout);
authRouter.get("/me", requireAuth, authController.me);
