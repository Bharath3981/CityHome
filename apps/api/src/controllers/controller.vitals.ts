// Real visitors' Web Vitals, written to the log. On AWS a log filter turns them into metrics (Phase 10).
import type { Request, Response } from "express";
import { vitalBody } from "../dtos/dto.vitals.js";
import { parse } from "../middlewares/middleware.validate.js";

// "/orders/17" becomes "/orders/:n": pages can be grouped, and no order or product is named in the log.
export const pageOf = (path: string): string => path.replace(/^\/product\/.*/, "/product/:n").replace(/\/\d+(?=\/|$)/g, "/:n");

export function record(req: Request, res: Response): void {
  const { path, ...vital } = parse(vitalBody, req.body);
  req.log.info({ vital: { ...vital, page: pageOf(path) } }, "web vital");
  res.status(204).end();
}
