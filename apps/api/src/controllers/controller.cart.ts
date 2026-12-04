import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { addItemBody, setQuantityBody, skuParams } from "../dtos/dto.cart.js";
import { NotFoundError } from "../errors/error.app.js";
import { parse } from "../middlewares/middleware.validate.js";
import * as cartService from "../services/service.cart.js";
import { CART_COOKIE, readCookie, setCartCookie } from "../utils/util.cookie.js";

const UUID = /^[0-9a-f-]{36}$/;

export const guestId = (req: Request): string | undefined => {
  const value = readCookie(req, CART_COOKIE);
  return value && UUID.test(value) ? value : undefined;
};

// Whose cart is this? The account when logged in, else the guest cookie. Never anything the request body says.
function owner(req: Request, res: Response): string | null {
  const userId = res.locals.userId as string | undefined;
  if (userId) return cartService.userCart(userId);
  const guest = guestId(req);
  return guest ? cartService.guestCart(guest) : null;
}

async function send(res: Response, pk: string | null): Promise<void> {
  res.setHeader("cache-control", "no-store");
  res.json(await cartService.view(pk));
}

export async function get(req: Request, res: Response): Promise<void> {
  await send(res, owner(req, res));
}

export async function add(req: Request, res: Response): Promise<void> {
  const { sku, quantity } = parse(addItemBody, req.body);
  let pk = owner(req, res);
  const fresh = pk ? undefined : randomUUID(); // a guest's first item
  if (fresh) pk = cartService.guestCart(fresh);
  await cartService.addItem(pk!, sku, quantity);
  if (fresh) setCartCookie(res, fresh);
  await send(res, pk);
}

const existing = (req: Request, res: Response): string => {
  const pk = owner(req, res);
  if (!pk) throw new NotFoundError("There is no cart.");
  return pk;
};

export async function update(req: Request, res: Response): Promise<void> {
  const pk = existing(req, res);
  await cartService.setQuantity(pk, parse(skuParams, req.params).sku, parse(setQuantityBody, req.body).quantity);
  await send(res, pk);
}

export async function remove(req: Request, res: Response): Promise<void> {
  const pk = existing(req, res);
  await cartService.removeItem(pk, parse(skuParams, req.params).sku);
  await send(res, pk);
}
