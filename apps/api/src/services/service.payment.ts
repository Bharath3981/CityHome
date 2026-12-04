// Taking money. The browser starts a payment; only Stripe's signed webhook says that it happened.
import type { Prisma } from "@prisma/client";
import { paymentGateway, readEvent, type PaymentEvent } from "../adapters/adapter.payment.js";
import { env } from "../config/env.js";
import { AppError } from "../errors/error.app.js";
import * as orderRepo from "../repos/repo.order.js";
import * as paymentRepo from "../repos/repo.payment.js";
import * as cartService from "./service.cart.js";
import { mine, type Viewer } from "./service.order.js";

const notConfigured = () => new AppError(503, "PAYMENTS_NOT_CONFIGURED", "Payments are not set up on this server.");

export interface Log {
  error(details: object, message: string): void;
}

export async function start(viewer: Viewer, number: number): Promise<{ clientSecret: string; publishableKey: string }> {
  const order = await mine(viewer, number);
  const gateway = paymentGateway();
  if (!gateway) throw notConfigured();
  if (order.status !== "PENDING_PAYMENT") throw new AppError(409, "NOT_PAYABLE", "This order is not waiting for payment.");
  const expires = order.stock_reservation.find((r) => r.status === "HELD")?.expires_at;
  if (!expires || expires <= new Date()) throw new AppError(409, "HOLD_EXPIRED", "The items are no longer held. Please order again.");

  const [existing] = await paymentRepo.findOpen(order.id);
  const intent = existing
    ? await gateway.getIntent(existing.stripe_payment_intent_id)
    : // the amount is the order's, never anything the browser says
      await gateway.createIntent({ amountMinor: Number(order.total_minor), currency: order.currency, orderId: order.id, email: order.email });
  await paymentRepo.record(order.id, intent.id, Number(order.total_minor));
  return { clientSecret: intent.clientSecret, publishableKey: gateway.publishableKey };
}

async function emptyCartOf(orderNumber: number, lines: { sku: string; quantity: number }[], log: Log): Promise<void> {
  try {
    const scope = await orderRepo.findScope(orderNumber); // the cart the order was made from
    if (scope) await cartService.removeOrdered(scope, lines);
  } catch (error) {
    log.error({ err: error, orderNumber }, "paid, but the cart was not emptied");
  }
}

async function paid(event: PaymentEvent, log: Log): Promise<void> {
  let payment = await paymentRepo.findByIntent(event.intent.id);
  let order = await orderRepo.findById(payment?.order_id ?? event.intent.orderId ?? "00000000-0000-0000-0000-000000000000");
  if (!order) return log.error({ intent: event.intent.id }, "payment for an unknown order");
  payment ??= await paymentRepo.record(order.id, event.intent.id, Number(order.total_minor));
  if (event.intent.amountReceived !== Number(order.total_minor)) {
    return log.error({ order: Number(order.number), received: event.intent.amountReceived }, "paid amount differs from the order: not confirmed");
  }

  const { id: orderId, number } = order;
  const confirmed = await orderRepo.transaction(async (tx) => {
    await paymentRepo.succeed(tx, event.intent.id, event.intent.methodType);
    if (!(await orderRepo.claimConfirm(tx, orderId))) return false;
    await orderRepo.consumeHeld(tx, orderId);
    await orderRepo.addOutbox(tx, orderId, "order.confirmed", { number: Number(number) });
    return true;
  });
  if (confirmed) return emptyCartOf(Number(number), order.order_item, log);

  // Not confirmed by us. If the order was cancelled meanwhile, the money must go back.
  order = (await orderRepo.findById(orderId))!;
  payment = (await paymentRepo.findByIntent(event.intent.id))!;
  if (order.status === "CANCELLED" && payment.refunded_minor === 0n) {
    const gateway = paymentGateway();
    if (!gateway) throw notConfigured(); // Stripe will send the event again
    const refund = await gateway.refund(event.intent.id);
    await paymentRepo.recordRefund(payment.id, payment.amount_minor, refund.id, "Paid after the order was cancelled");
  }
}

// An error here answers Stripe with a failure, and Stripe sends the event again later.
export async function webhook(body: Buffer, signature: string, log: Log): Promise<void> {
  if (!env.STRIPE_WEBHOOK_SECRET) throw notConfigured();
  let event: PaymentEvent;
  try {
    event = readEvent(body, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch {
    throw new AppError(400, "BAD_SIGNATURE", "The signature is not valid.");
  }
  if (!["payment_intent.succeeded", "payment_intent.payment_failed"].includes(event.type)) return;
  if ((await paymentRepo.storeEvent(event.id, event.type, event.raw as Prisma.InputJsonValue)).done) return;

  if (event.type === "payment_intent.succeeded") await paid(event, log);
  // A failed try leaves the order waiting: the shopper can try another card while the items are held.
  else await paymentRepo.setStatusUnlessSucceeded(event.intent.id, "FAILED");
  await paymentRepo.markProcessed(event.id);
}
