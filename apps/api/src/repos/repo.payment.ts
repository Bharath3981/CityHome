import type { Prisma, payment_status } from "@prisma/client";
import { db } from "./repo.client.js";

type Tx = Prisma.TransactionClient;

export const findByIntent = (intentId: string) => db.payment.findUnique({ where: { stripe_payment_intent_id: intentId } });
export const findOpen = (orderId: string) => db.payment.findMany({ where: { order_id: orderId, status: { in: ["REQUIRES_PAYMENT", "PROCESSING", "FAILED"] } } });
export const record = (orderId: string, intentId: string, amountMinor: number) =>
  db.payment.upsert({
    where: { stripe_payment_intent_id: intentId },
    create: { order_id: orderId, stripe_payment_intent_id: intentId, amount_minor: amountMinor },
    update: {},
  });

// A late "failed" or "cancelled" must never overwrite "succeeded": events can arrive in any order.
export const setStatusUnlessSucceeded = (intentId: string, status: payment_status) =>
  db.payment.updateMany({ where: { stripe_payment_intent_id: intentId, status: { not: "SUCCEEDED" } }, data: { status } });
export const succeed = (tx: Tx, intentId: string, methodType: string | null) =>
  tx.payment.update({ where: { stripe_payment_intent_id: intentId }, data: { status: "SUCCEEDED", method_type: methodType } });

export const recordRefund = (paymentId: string, amountMinor: bigint, stripeRefundId: string, reason: string) =>
  db.$transaction(async (tx) => {
    const changed = await tx.payment.updateMany({ where: { id: paymentId, refunded_minor: 0 }, data: { refunded_minor: amountMinor } });
    if (changed.count !== 1) return;
    await tx.refund.create({ data: { payment_id: paymentId, stripe_refund_id: stripeRefundId, amount_minor: amountMinor, reason } });
    const { order_id } = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    await tx.outbox.create({ data: { aggregate_id: order_id, event_type: "order.refunded", payload: {} } });
  });

// ---------- webhook events: each stored once ----------
export async function storeEvent(eventId: string, type: string, payload: Prisma.InputJsonValue): Promise<{ done: boolean }> {
  const key = { provider_event_id: { provider: "stripe", event_id: eventId } };
  await db.webhook_event.createMany({ data: [{ provider: "stripe", event_id: eventId, type, payload }], skipDuplicates: true });
  return { done: (await db.webhook_event.findUniqueOrThrow({ where: key })).processed_at !== null };
}
export const markProcessed = (eventId: string) =>
  db.webhook_event.update({ where: { provider_event_id: { provider: "stripe", event_id: eventId } }, data: { processed_at: new Date() } });
