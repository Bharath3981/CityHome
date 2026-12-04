import type { Request, Response } from "express";
import { orderParams } from "../dtos/dto.checkout.js";
import { AppError } from "../errors/error.app.js";
import { parse } from "../middlewares/middleware.validate.js";
import * as paymentService from "../services/service.payment.js";
import { viewer } from "./controller.checkout.js";

export async function start(req: Request, res: Response): Promise<void> {
  res.setHeader("cache-control", "no-store");
  res.json(await paymentService.start(viewer(req, res), parse(orderParams, req.params).number));
}

// Called by Stripe, not by a browser: no cookie, no login. The signature over the untouched body is the proof.
export async function stripeWebhook(req: Request, res: Response): Promise<void> {
  const signature = req.get("stripe-signature");
  if (!signature || !Buffer.isBuffer(req.body)) throw new AppError(400, "BAD_SIGNATURE", "The signature is not valid.");
  await paymentService.webhook(req.body, signature, req.log);
  res.json({ received: true });
}
