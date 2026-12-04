import type { RequestHandler } from "express";
import { UnauthorizedError } from "../errors/error.app.js";
import { checkAccess } from "../services/service.token.js";
import { ACCESS_COOKIE, readCookie } from "../utils/util.cookie.js";

// Puts res.locals.userId when somebody is logged in; guests pass. An expired or false token is refused, never ignored.
export const optionalAuth: RequestHandler = (req, res, next) => {
  const token = readCookie(req, ACCESS_COOKIE);
  if (token) {
    const result = checkAccess(token);
    if (result.kind === "expired") throw new UnauthorizedError("TOKEN_EXPIRED", "The session needs a refresh.");
    if (result.kind === "invalid") throw new UnauthorizedError("NOT_LOGGED_IN", "Please log in again.");
    res.locals.userId = result.userId;
  }
  next();
};

export const requireAuth: RequestHandler = (req, res, next) => {
  optionalAuth(req, res, (error?: unknown) => {
    if (error) return next(error);
    if (!res.locals.userId) return next(new UnauthorizedError("NOT_LOGGED_IN", "Please log in."));
    next();
  });
};
