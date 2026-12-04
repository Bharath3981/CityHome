// Reads and writes for staff work: orders, shipments, returns and the audit log.
import type { Prisma, order_status, return_status } from "@prisma/client";
import { db } from "./repo.client.js";

type Tx = Prisma.TransactionClient;

export const transaction = <T>(work: (tx: Tx) => Promise<T>) => db.$transaction(work, { maxWait: 10_000, timeout: 30_000 });

const full = {
  order_item: { orderBy: { sku: "asc" }, include: { shipment_item: true, return_request: { orderBy: { requested_at: "asc" } } } },
  shipment: { include: { shipment_item: true } },
  order_status_history: { orderBy: { id: "asc" } },
  stock_reservation: true,
  payment: true,
} satisfies Prisma.customer_orderInclude;

export type FullOrder = Prisma.customer_orderGetPayload<{ include: typeof full }>;

export const findOrder = (number: number) => db.customer_order.findUnique({ where: { number }, include: full });

// Everything that changes an order first locks its row, so two people working on it take turns.
export async function lockOrder(tx: Tx, number: number): Promise<FullOrder | null> {
  await tx.$queryRaw`SELECT id FROM customer_order WHERE number = ${number} FOR UPDATE`;
  return tx.customer_order.findUnique({ where: { number }, include: full });
}

// Newest first. "before" is the last number of the previous page (a cursor), so new orders do not shift the pages.
export const listOrders = (status: order_status | undefined, before: number | undefined, take: number) =>
  db.customer_order.findMany({ where: { status, number: before ? { lt: before } : undefined }, orderBy: { number: "desc" }, take });

export async function setStatus(tx: Tx, order: { id: string; status: order_status }, to: order_status, userId: string | null, note: string): Promise<void> {
  if (order.status === to) return;
  await tx.customer_order.update({ where: { id: order.id }, data: { status: to, version: { increment: 1 } } });
  await tx.order_status_history.create({ data: { order_id: order.id, from_status: order.status, to_status: to, changed_by: userId, note } });
}

export const audit = (tx: Tx, actorId: string, action: string, entity: string, entityId: string, detail: Prisma.InputJsonValue = {}) =>
  tx.audit_log.create({ data: { actor_id: actorId, action, entity, entity_id: entityId, detail } });

export const listAudit = (take: number) => db.audit_log.findMany({ orderBy: { id: "desc" }, take, include: { app_user: { select: { email: true } } } });

export const createShipment = (tx: Tx, orderId: string, date: Date, items: { itemId: string; quantity: number }[]) =>
  tx.shipment.create({
    data: { order_id: orderId, scheduled_date: date, shipped_at: new Date(), shipment_item: { create: items.map((i) => ({ order_item_id: i.itemId, quantity: i.quantity })) } },
  });
export const findShipment = (id: string) => db.shipment.findUnique({ where: { id }, include: { customer_order: true } });
export const markDelivered = (tx: Tx, id: string) => tx.shipment.update({ where: { id }, data: { delivered_at: new Date() } });

export const restock = (tx: Tx, locationId: string, variantId: string, quantity: number) =>
  tx.inventory.update({ where: { location_id_variant_id: { location_id: locationId, variant_id: variantId } }, data: { on_hand: { increment: quantity } } });

export async function addRefund(tx: Tx, paymentId: string, amountMinor: number, stripeRefundId: string, reason: string, userId: string, returnId: string | null): Promise<void> {
  // the database refuses refunded_minor above amount_minor
  await tx.payment.update({ where: { id: paymentId }, data: { refunded_minor: { increment: amountMinor } } });
  await tx.refund.create({ data: { payment_id: paymentId, amount_minor: amountMinor, stripe_refund_id: stripeRefundId, reason, created_by: userId, return_request_id: returnId } });
}

// ---------- returns ----------
export const createReturn = (tx: Tx, orderItemId: string, quantity: number, reason: string) =>
  tx.return_request.create({ data: { order_item_id: orderItemId, quantity, reason } });
export const findReturn = (id: string) => db.return_request.findUnique({ where: { id }, include: { order_item: { include: { customer_order: true } } } });
export const setReturnStatus = (tx: Tx, id: string, status: return_status) => tx.return_request.update({ where: { id }, data: { status } });
export const listReturns = (status: return_status | undefined) =>
  db.return_request.findMany({ where: { status }, orderBy: { requested_at: "desc" }, take: 100, include: { order_item: { include: { customer_order: true } } } });
