// The role is read from the database on every staff request, not from the login token: taking it away works at once.
import type { RequestHandler } from "express";
import { permissionsOf, type Permission } from "../config/permissions.js";
import { AppError } from "../errors/error.app.js";
import * as userRepo from "../repos/repo.user.js";

export const requirePermission =
  (permission: Permission): RequestHandler =>
  async (_req, res, next) => {
    const user = await userRepo.findById(res.locals.userId as string);
    if (!user || !permissionsOf(user.role).includes(permission)) throw new AppError(403, "FORBIDDEN", "You are not allowed to do this.");
    next();
  };
