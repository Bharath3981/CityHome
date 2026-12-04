import type { Request, Response } from "express";
import * as dto from "../dtos/dto.admin.js";
import { orderParams } from "../dtos/dto.checkout.js";
import { productNumberParams } from "../dtos/dto.catalog.js";
import { AppError } from "../errors/error.app.js";
import { parse } from "../middlewares/middleware.validate.js";
import * as catalogAdmin from "../services/service.catalog-admin.js";
import * as fulfilment from "../services/service.fulfilment.js";
import * as returns from "../services/service.return.js";
import * as shopper from "../services/service.shopper.js";

const staff = (res: Response) => res.locals.userId as string;
const number = (req: Request) => parse(orderParams, req.params).number;
const id = (req: Request) => parse(dto.idParams, req.params).id;

export async function orders(req: Request, res: Response): Promise<void> {
  const q = parse(dto.orderListQuery, req.query);
  res.json(await fulfilment.listOrders(q.status, q.before));
}
export const order = async (req: Request, res: Response) => void res.json(await fulfilment.getOrder(number(req)));
export const prepare = async (req: Request, res: Response) => void res.json(await fulfilment.prepare(number(req), staff(res)));
export const ship = async (req: Request, res: Response) => void res.json(await fulfilment.ship(number(req), parse(dto.shipmentBody, req.body).items, staff(res)));
export const deliver = async (req: Request, res: Response) => void res.json(await fulfilment.deliver(id(req), staff(res)));
export const cancel = async (req: Request, res: Response) => void res.json(await fulfilment.cancel(number(req), staff(res)));
export const audit = async (_req: Request, res: Response) => void res.json({ entries: await fulfilment.auditLog() });

export const returnList = async (req: Request, res: Response) => void res.json({ returns: await returns.list(parse(dto.returnListQuery, req.query).status) });
export const approveReturn = async (req: Request, res: Response) => void res.json(await returns.decide(id(req), true, staff(res)));
export const rejectReturn = async (req: Request, res: Response) => void res.json(await returns.decide(id(req), false, staff(res)));
export const receiveReturn = async (req: Request, res: Response) => void res.json(await returns.receive(id(req), parse(dto.receiveBody, req.body).restock, staff(res)));
export const refundReturn = async (req: Request, res: Response) => void res.json(await returns.refund(id(req), staff(res)));

export const reviews = async (_req: Request, res: Response) => void res.json({ reviews: await shopper.pending() });
export async function approveReview(req: Request, res: Response): Promise<void> {
  await shopper.moderate(id(req), true, staff(res));
  res.status(204).end();
}
export async function rejectReview(req: Request, res: Response): Promise<void> {
  await shopper.moderate(id(req), false, staff(res));
  res.status(204).end();
}

export async function products(req: Request, res: Response): Promise<void> {
  const q = parse(dto.catalogListQuery, req.query);
  res.json(await catalogAdmin.list(q.q, q.page));
}
export async function updateProduct(req: Request, res: Response): Promise<void> {
  await catalogAdmin.updateProduct(parse(productNumberParams, req.params).number, parse(dto.productPatch, req.body), staff(res));
  res.status(204).end();
}
export async function updateVariant(req: Request, res: Response): Promise<void> {
  await catalogAdmin.updateVariant(parse(dto.skuParams, req.params).sku, parse(dto.variantPatch, req.body), staff(res));
  res.status(204).end();
}
export async function setStock(req: Request, res: Response): Promise<void> {
  const body = parse(dto.stockBody, req.body);
  await catalogAdmin.setStock(parse(dto.skuParams, req.params).sku, body.locationId, body.onHand, staff(res));
  res.status(204).end();
}
export async function importCatalog(req: Request, res: Response): Promise<void> {
  if (typeof req.body !== "string") throw new AppError(400, "VALIDATION_ERROR", "Send the file as text/csv.");
  res.json(await catalogAdmin.importCsv(req.body, parse(dto.importQuery, req.query).dryRun, staff(res)));
}
