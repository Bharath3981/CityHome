// The two tokens of a login: a short access token (a signed JWT, not stored) and a long refresh token (random,
// stored only as a hash).
import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export const ACCESS_SECONDS = 15 * 60;
export const REFRESH_SECONDS = 30 * 24 * 60 * 60;

export const signAccess = (userId: string, seconds = ACCESS_SECONDS): string =>
  jwt.sign({}, env.JWT_SECRET, { algorithm: "HS256", subject: userId, expiresIn: seconds, audience: "cityhome" });

export type AccessCheck = { kind: "ok"; userId: string } | { kind: "expired" } | { kind: "invalid" };

export function checkAccess(token: string): AccessCheck {
  try {
    // the algorithm is fixed here, never taken from the token
    const claims = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"], audience: "cityhome" });
    return typeof claims === "object" && claims.sub ? { kind: "ok", userId: claims.sub } : { kind: "invalid" };
  } catch (error) {
    return { kind: error instanceof jwt.TokenExpiredError ? "expired" : "invalid" };
  }
}

export const newRefreshToken = (): string => randomBytes(32).toString("base64url");
export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");
