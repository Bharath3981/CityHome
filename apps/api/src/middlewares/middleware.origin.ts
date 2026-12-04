// Cross-site request forgery: another website must not be able to make a shopper's browser change something here.
// The cookies are SameSite=Lax already; this is the second wall. Reading methods are not checked.
import type { RequestHandler } from "express";
import { env } from "../config/env.js";
import { AppError } from "../errors/error.app.js";

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

export const checkOrigin: RequestHandler = (req, _res, next) => {
  if (!SAFE.has(req.method)) {
    const origin = req.get("origin");
    const site = req.get("sec-fetch-site");
    const wrongOrigin = origin !== undefined && origin !== new URL(env.WEB_ORIGIN).origin;
    if (wrongOrigin || site === "cross-site") throw new AppError(403, "FORBIDDEN_ORIGIN", "This request came from another site.");
  }
  next();
};
