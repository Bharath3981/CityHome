import type { Request, Response } from "express";
import { skuParams } from "../dtos/dto.admin.js";
import { productNumberParams } from "../dtos/dto.catalog.js";
import { orderParams } from "../dtos/dto.checkout.js";
import { returnBody, reviewBody } from "../dtos/dto.shopper.js";
import { parse } from "../middlewares/middleware.validate.js";
import * as returns from "../services/service.return.js";
import * as shopper from "../services/service.shopper.js";
import { viewer } from "./controller.checkout.js";

const userId = (res: Response) => res.locals.userId as string;
const noStore = (res: Response) => res.setHeader("cache-control", "no-store");

export async function reviews(req: Request, res: Response): Promise<void> {
  noStore(res);
  res.json(await shopper.reviews(parse(productNumberParams, req.params).number));
}
export async function addReview(req: Request, res: Response): Promise<void> {
  await shopper.addReview(userId(res), parse(productNumberParams, req.params).number, parse(reviewBody, req.body));
  res.status(201).json({ message: "Thank you. Your review will show after a check." });
}
export async function wishlist(_req: Request, res: Response): Promise<void> {
  noStore(res);
  res.json(await shopper.wishlist(userId(res)));
}
export async function addWish(req: Request, res: Response): Promise<void> {
  noStore(res);
  res.json(await shopper.addWish(userId(res), parse(skuParams, req.params).sku));
}
export async function removeWish(req: Request, res: Response): Promise<void> {
  noStore(res);
  res.json(await shopper.removeWish(userId(res), parse(skuParams, req.params).sku));
}
export async function requestReturn(req: Request, res: Response): Promise<void> {
  noStore(res);
  res.status(201).json(await returns.request(viewer(req, res), parse(orderParams, req.params).number, parse(returnBody, req.body)));
}
