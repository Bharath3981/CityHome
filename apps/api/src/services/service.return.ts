// Returns: the buyer asks; staff approve, receive the goods, then give the money back.
import type { return_status } from "@prisma/client";
import { paymentGateway } from "../adapters/adapter.payment.js";
import type { ReturnBody } from "../dtos/dto.shopper.js";
import { AppError, NotFoundError } from "../errors/error.app.js";
import { returnable } from "../mappers/mapper.admin.js";
import * as adminRepo from "../repos/repo.admin.js";
import * as orderRepo from "../repos/repo.order.js";
import { get, mine, type Viewer } from "./service.order.js";

export async function request(viewer: Viewer, number: number, body: ReturnBody) {
  await mine(viewer, number);
  await adminRepo.transaction(async (tx) => {
    const order = (await adminRepo.lockOrder(tx, number))!; // locked, so two requests cannot both take the last piece
    const item = order.order_item.find((i) => i.sku === body.sku);
    if (!item || body.quantity > returnable(order, item)) throw new AppError(409, "NOT_RETURNABLE", "That many cannot be returned. Returns are open for 30 days after delivery.");
    await adminRepo.createReturn(tx, item.id, body.quantity, body.reason);
  });
  return get(viewer, number);
}

export async function list(status: return_status | undefined) {
  return (await adminRepo.listReturns(status)).map((r) => ({
    id: r.id,
    orderNumber: Number(r.order_item.customer_order.number),
    sku: r.order_item.sku,
    name: r.order_item.name,
    quantity: r.quantity,
    reason: r.reason,
    status: r.status,
    requestedAt: r.requested_at.toISOString(),
  }));
}

type Tx = Parameters<Parameters<typeof adminRepo.transaction>[0]>[0];

// The state is read again after the order is locked: of two clicks, one wins.
async function step(id: string, from: return_status, work: (tx: Tx, order: adminRepo.FullOrder, item: adminRepo.FullOrder["order_item"][number], quantity: number) => Promise<void>) {
  const found = await adminRepo.findReturn(id);
  if (!found) throw new NotFoundError("There is no such return.");
  await adminRepo.transaction(async (tx) => {
    const order = (await adminRepo.lockOrder(tx, Number(found.order_item.customer_order.number)))!;
    const item = order.order_item.find((i) => i.id === found.order_item_id)!;
    const current = item.return_request.find((r) => r.id === id)!;
    if (current.status !== from) throw new AppError(409, "WRONG_STATE", `The return is ${current.status.toLowerCase()}, not ${from.toLowerCase()}.`);
    await work(tx, order, item, current.quantity);
  });
  return { id, status: (await adminRepo.findReturn(id))!.status };
}

export const decide = (id: string, approve: boolean, staffId: string) =>
  step(id, "REQUESTED", async (tx) => {
    await adminRepo.setReturnStatus(tx, id, approve ? "APPROVED" : "REJECTED");
    await adminRepo.audit(tx, staffId, approve ? "return.approve" : "return.reject", "return", id);
  });

export const receive = (id: string, restock: boolean, staffId: string) =>
  step(id, "APPROVED", async (tx, order, item, quantity) => {
    await adminRepo.setReturnStatus(tx, id, "RECEIVED");
    if (restock) await adminRepo.restock(tx, order.location_id, item.variant_id, quantity);
    await adminRepo.audit(tx, staffId, "return.receive", "return", id, { restock });
  });

// The price of the pieces and their share of the tax. The delivery fee is not given back.
export const refund = (id: string, staffId: string) =>
  step(id, "RECEIVED", async (tx, order, item, quantity) => {
    const payment = order.payment.find((p) => p.status === "SUCCEEDED");
    const gateway = paymentGateway();
    if (!payment || !gateway) throw new AppError(503, "CANNOT_REFUND", "The payment cannot be refunded here.");
    const goods = Number(item.unit_price_minor) * quantity;
    const tax = Math.round((goods * Number(order.tax_minor)) / Number(order.subtotal_minor));
    const amount = Math.min(goods + tax, Number(payment.amount_minor - payment.refunded_minor));
    if (amount > 0) {
      const made = await gateway.refund(payment.stripe_payment_intent_id, { amountMinor: amount, key: `return-${id}` });
      await adminRepo.addRefund(tx, payment.id, amount, made.id, "Returned goods", staffId, id);
    }
    await adminRepo.setReturnStatus(tx, id, "REFUNDED");
    await orderRepo.addOutbox(tx, order.id, "return.refunded", {});
    await adminRepo.audit(tx, staffId, "return.refund", "return", id, { amountMinor: amount });
  });
