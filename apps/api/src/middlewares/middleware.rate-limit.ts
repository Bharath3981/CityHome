// Slows down guessing passwords and abusing checkout. If Redis is away the request is let through ("fail open"):
// selling matters more here than counting; the failure is logged.
import { createHash } from "node:crypto";
import type { Request, RequestHandler, Response } from "express";
import { env } from "../config/env.js";
import { RateLimitError } from "../errors/error.app.js";
import { hit } from "../services/service.rate-limit.js";

// Off in tests, where hundreds of logins come from one address; the rate limit tests turn it on.
export const rateLimiting = { on: env.NODE_ENV !== "test" };

interface Rule {
  name: string;
  limit: number;
  windowSeconds: number;
  by: (req: Request, res: Response) => string;
}

function limit(...rules: Rule[]): RequestHandler {
  return async (req, res, next) => {
    if (!rateLimiting.on) return next();
    for (const rule of rules) {
      // hashed: no email or address is readable in Redis
      const who = createHash("sha256").update(rule.by(req, res)).digest("base64url");
      const result = await hit(`${rule.name}:${who}`, rule.limit, rule.windowSeconds);
      if (!result) {
        req.log?.warn({ rule: rule.name }, "rate limit not checked: Redis is not available");
        continue;
      }
      if (!result.allowed) {
        res.setHeader("retry-after", result.resetSeconds);
        throw new RateLimitError(result.resetSeconds);
      }
    }
    next();
  };
}

const address = (req: Request) => req.ip ?? "unknown";
const shopper = (req: Request, res: Response) => (res.locals.userId as string | undefined) ?? address(req);
const email = (req: Request) => String((req.body as { email?: unknown } | undefined)?.email ?? "").trim().toLowerCase();

const MINUTE = 60;
export const limits = {
  login: limit(
    { name: "login-ip", limit: 100, windowSeconds: 15 * MINUTE, by: address },
    // the tight one: guesses at one account from one address
    { name: "login-pair", limit: 10, windowSeconds: 15 * MINUTE, by: (req) => `${address(req)} ${email(req)}` },
    // guesses at one account from many addresses
    { name: "login-email", limit: 50, windowSeconds: 15 * MINUTE, by: email },
  ),
  register: limit({ name: "register", limit: 30, windowSeconds: 60 * MINUTE, by: address }),
  refresh: limit({ name: "refresh", limit: 120, windowSeconds: MINUTE, by: address }),
  quote: limit({ name: "quote", limit: 120, windowSeconds: MINUTE, by: shopper }),
  checkout: limit({ name: "checkout", limit: 30, windowSeconds: 10 * MINUTE, by: shopper }),
  write: limit({ name: "write", limit: 30, windowSeconds: 10 * MINUTE, by: shopper }),
  vitals: limit({ name: "vitals", limit: 600, windowSeconds: MINUTE, by: address }),
  pay: limit({ name: "pay", limit: 30, windowSeconds: 10 * MINUTE, by: shopper }),
};
