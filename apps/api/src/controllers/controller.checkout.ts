import type { Request, Response } from "express";
import { checkoutBody, estimateQuery, idempotencyKey, orderParams, quoteBody, storesQuery } from "../dtos/dto.checkout.js";
import { AppError } from "../errors/error.app.js";
import { parse } from "../middlewares/middleware.validate.js";
import * as cartService from "../services/service.cart.js";
import * as checkoutService from "../services/service.checkout.js";
import * as deliveryService from "../services/service.delivery.js";
import * as orderService from "../services/service.order.js";
import { guestId } from "./controller.cart.js";

const userId = (res: Response) => (res.locals.userId as string | undefined) ?? null;

function cartKey(req: Request, res: Response): string | null {
  const user = userId(res);
  if (user) return cartService.userCart(user);
  const guest = guestId(req);
  return guest ? cartService.guestCart(guest) : null;
}

export function viewer(req: Request, res: Response): orderService.Viewer {
  const guest = guestId(req);
  return { userId: userId(res), scopes: guest ? [cartService.guestCart(guest)] : [] };
}

const noStore = (res: Response) => res.setHeader("cache-control", "no-store");

export async function estimate(req: Request, res: Response): Promise<void> {
  const q = parse(estimateQuery, req.query);
  noStore(res);
  res.json(await deliveryService.estimate(q.postalCode, q.sku, q.quantity));
}

export async function stores(req: Request, res: Response): Promise<void> {
  noStore(res);
  res.json({ stores: await deliveryService.stores(parse(storesQuery, req.query).sku) });
}

export async function showrooms(_req: Request, res: Response): Promise<void> {
  res.json({ stores: await deliveryService.showrooms() });
}

export async function quote(req: Request, res: Response): Promise<void> {
  noStore(res);
  res.json(await checkoutService.quote(cartKey(req, res), parse(quoteBody, req.body)));
}

export async function checkout(req: Request, res: Response): Promise<void> {
  const body = parse(checkoutBody, req.body);
  const key = parse(idempotencyKey, req.get("idempotency-key"));
  const pk = cartKey(req, res);
  if (!pk) throw new AppError(400, "CART_EMPTY", "The cart is empty.");
  noStore(res);
  res.status(201).json(await checkoutService.checkout({ userId: userId(res), scope: pk, cartKey: pk }, key, body));
}

export async function getOrder(req: Request, res: Response): Promise<void> {
  noStore(res);
  res.json(await orderService.get(viewer(req, res), parse(orderParams, req.params).number));
}

export async function listOrders(_req: Request, res: Response): Promise<void> {
  noStore(res);
  res.json({ orders: await orderService.list(userId(res)!) });
}

export async function cancelOrder(req: Request, res: Response): Promise<void> {
  noStore(res);
  res.json(await orderService.cancel(viewer(req, res), parse(orderParams, req.params).number));
}
