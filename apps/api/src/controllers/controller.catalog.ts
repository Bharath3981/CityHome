// Express 5 passes a rejected promise to the error handler, so there is no try/catch here.
import type { Request, Response } from "express";
import { productListQuery, productNumberParams } from "../dtos/dto.catalog.js";
import { parse, publicFor } from "../middlewares/middleware.validate.js";
import * as catalogService from "../services/service.catalog.js";

export async function categories(_req: Request, res: Response): Promise<void> {
  const data = await catalogService.getCategories();
  publicFor(res, 300);
  res.json({ categories: data });
}

export async function products(req: Request, res: Response): Promise<void> {
  const data = await catalogService.listProducts(parse(productListQuery, req.query));
  publicFor(res, 60);
  res.json(data);
}

export async function product(req: Request, res: Response): Promise<void> {
  const data = await catalogService.getProduct(parse(productNumberParams, req.params).number);
  publicFor(res, 60);
  res.json(data);
}

export async function availability(req: Request, res: Response): Promise<void> {
  const data = await catalogService.getAvailability(parse(productNumberParams, req.params).number);
  res.setHeader("cache-control", "no-store");
  res.json(data);
}
