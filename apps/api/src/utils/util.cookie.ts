// The cookies of the shop. All are httpOnly, so a script in the page cannot read them.
// The paths are the paths the BROWSER sees: it calls /api/... on the web app, which forwards to this API.
import type { CookieOptions, Request, Response } from "express";
import { env } from "../config/env.js";
import { REFRESH_SECONDS } from "../services/service.token.js";

export const ACCESS_COOKIE = "ch_access";
export const REFRESH_COOKIE = "ch_refresh";
export const CART_COOKIE = "ch_cart";
const CART_SECONDS = 30 * 24 * 60 * 60;

const base: CookieOptions = { httpOnly: true, sameSite: "lax", secure: env.NODE_ENV === "production" };
const accessOptions: CookieOptions = { ...base, path: "/api" };
const refreshOptions: CookieOptions = { ...base, path: "/api/v1/auth" }; // sent only to the login endpoints
const cartOptions: CookieOptions = { ...base, path: "/api" };

export const readCookie = (req: Request, name: string): string | undefined => {
  const value = (req.cookies as Record<string, unknown> | undefined)?.[name];
  return typeof value === "string" && value.length > 0 && value.length <= 2000 ? value : undefined;
};

export function setLoginCookies(res: Response, accessToken: string, refreshToken: string): void {
  // The access cookie outlives the 15-minute token inside it on purpose: an expired token must still ARRIVE, so the
  // API can answer "expired, refresh" instead of quietly treating the shopper as a guest.
  res.cookie(ACCESS_COOKIE, accessToken, { ...accessOptions, maxAge: REFRESH_SECONDS * 1000 });
  res.cookie(REFRESH_COOKIE, refreshToken, { ...refreshOptions, maxAge: REFRESH_SECONDS * 1000 });
}

export function clearLoginCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE, accessOptions);
  res.clearCookie(REFRESH_COOKIE, refreshOptions);
}

export const setCartCookie = (res: Response, guestId: string) => res.cookie(CART_COOKIE, guestId, { ...cartOptions, maxAge: CART_SECONDS * 1000 });
export const clearCartCookie = (res: Response) => res.clearCookie(CART_COOKIE, cartOptions);
