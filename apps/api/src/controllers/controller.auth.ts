import type { Request, Response } from "express";
import { loginBody, registerBody } from "../dtos/dto.auth.js";
import { UnauthorizedError } from "../errors/error.app.js";
import { parse } from "../middlewares/middleware.validate.js";
import * as authService from "../services/service.auth.js";
import * as cartService from "../services/service.cart.js";
import { clearCartCookie, clearLoginCookies, readCookie, REFRESH_COOKIE, setLoginCookies } from "../utils/util.cookie.js";
import { guestId } from "./controller.cart.js";

async function loggedIn(req: Request, res: Response, login: authService.Login, status = 200): Promise<void> {
  const guest = guestId(req);
  if (guest) {
    try {
      await cartService.mergeGuestCart(guest, login.user.id);
      clearCartCookie(res);
    } catch (error) {
      req.log.warn({ err: error }, "guest cart not merged"); // a cart problem must not stop a login
    }
  }
  setLoginCookies(res, login.accessToken, login.refreshToken);
  res.setHeader("cache-control", "no-store");
  res.status(status).json({ user: login.user });
}

export async function register(req: Request, res: Response): Promise<void> {
  await loggedIn(req, res, await authService.register(parse(registerBody, req.body)), 201);
}

export async function login(req: Request, res: Response): Promise<void> {
  await loggedIn(req, res, await authService.login(parse(loginBody, req.body)));
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const token = readCookie(req, REFRESH_COOKIE);
  try {
    if (!token) throw new UnauthorizedError("NOT_LOGGED_IN", "Please log in again.");
    const result = await authService.refresh(token);
    setLoginCookies(res, result.accessToken, result.refreshToken);
    res.setHeader("cache-control", "no-store");
    res.json({ user: result.user });
  } catch (error) {
    if (error instanceof UnauthorizedError) clearLoginCookies(res);
    throw error;
  }
}

export async function logout(req: Request, res: Response): Promise<void> {
  await authService.logout(readCookie(req, REFRESH_COOKIE));
  clearLoginCookies(res);
  clearCartCookie(res); // the next person on this computer starts with an empty cart
  res.status(204).end();
}

export async function me(_req: Request, res: Response): Promise<void> {
  res.setHeader("cache-control", "no-store");
  res.json({ user: await authService.me(res.locals.userId as string) });
}
