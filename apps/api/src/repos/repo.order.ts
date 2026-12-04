import type { Prisma } from "@prisma/client";
import { db } from "./repo.client.js";

type Tx = Prisma.TransactionClient;

export const transaction = <T>(work: (tx: Tx) => Promise<T>) => db.$transaction(work, { maxWait: 10_000, timeout: 15_000 });

// ---------- idempotency ----------
// true: this key is ours now. A second request with the same key waits here until the first one commits or rolls back.
export async function claimKey(tx: Tx, scope: string, key: string, requestHash: string): Promise<boolean> {
  const inserted = await tx.$executeRaw`INSERT INTO idempotency_key (scope, key, request_hash) VALUES (${scope}, ${key}, ${requestHash}) ON CONFLICT DO NOTHING`;
  return inserted === 1;
}
export const findKey = (scope: string, key: string) => db.idempotency_key.findUnique({ where: { scope_key: { scope, key } } });
export const saveResponse = (tx: Tx, scope: string, key: string, response: Prisma.InputJsonValue) =>
  tx.idempotency_key.update({ where: { scope_key: { scope, key } }, data: { status_code: 201, response } });
export const madeBy = async (scope: string, orderNumber: number) =>
  (await db.idempotency_key.count({ where: { scope, response: { path: ["number"], equals: orderNumber } } })) > 0;

// ---------- stock ----------
// One statement checks and takes. Of two buyers of the last item, the database lets exactly one through.
export async function holdStock(tx: Tx, locationId: string, variantId: string, quantity: number): Promise<boolean> {
  const rows = await tx.$executeRaw`UPDATE inventory SET reserved = reserved + ${quantity}
    WHERE location_id = ${locationId}::uuid AND variant_id = ${variantId}::uuid AND on_hand - reserved >= ${quantity}`;
  return rows === 1;
}
export const releaseStock = (tx: Tx, locationId: string, variantId: string, quantity: number) =>
  tx.inventory.update({ where: { location_id_variant_id: { location_id: locationId, variant_id: variantId } }, data: { reserved: { decrement: quantity } } });

// ---------- orders ----------
export const create = (tx: Tx, data: Prisma.customer_orderUncheckedCreateInput) => tx.customer_order.create({ data });

const withLines = {
  order_item: { orderBy: { sku: "asc" }, include: { shipment_item: true, return_request: { orderBy: { requested_at: "asc" } } } },
  shipment: true,
  stock_reservation: true,
} satisfies Prisma.customer_orderInclude;
export const findByNumber = (number: number) => db.customer_order.findUnique({ where: { number }, include: withLines });
export const findByUser = (userId: string) => db.customer_order.findMany({ where: { user_id: userId }, orderBy: { placed_at: "desc" }, take: 20, include: withLines });
export type OrderRow = NonNullable<Awaited<ReturnType<typeof findByNumber>>>;

export const findExpired = (now: Date) =>
  db.customer_order.findMany({
    where: { status: "PENDING_PAYMENT", stock_reservation: { some: { status: "HELD", expires_at: { lte: now } } } },
    select: { id: true },
    take: 100,
  });

// The status changes only if it is still PENDING_PAYMENT: so one order is cancelled, and its stock given back, once.
export async function claimCancel(tx: Tx, orderId: string, note: string, userId: string | null): Promise<boolean> {
  const changed = await tx.customer_order.updateMany({ where: { id: orderId, status: "PENDING_PAYMENT" }, data: { status: "CANCELLED", version: { increment: 1 } } });
  if (changed.count !== 1) return false;
  await tx.order_status_history.create({ data: { order_id: orderId, from_status: "PENDING_PAYMENT", to_status: "CANCELLED", note, changed_by: userId } });
  return true;
}
export const findHeld = (tx: Tx, orderId: string) => tx.stock_reservation.findMany({ where: { order_id: orderId, status: "HELD" }, orderBy: { variant_id: "asc" } });
export const markReleased = (tx: Tx, orderId: string) => tx.stock_reservation.updateMany({ where: { order_id: orderId, status: "HELD" }, data: { status: "RELEASED" } });
export const findOrder = (tx: Tx, orderId: string) => tx.customer_order.findUniqueOrThrow({ where: { id: orderId } });

// ---------- payment ----------
export const findById = (id: string) => db.customer_order.findUnique({ where: { id }, include: withLines });
export const findScope = async (orderNumber: number) =>
  (await db.idempotency_key.findFirst({ where: { response: { path: ["number"], equals: orderNumber } } }))?.scope ?? null;

// The same guard as for cancelling: of "paid" and "expired", only the first one to arrive changes the order.
export async function claimConfirm(tx: Tx, orderId: string): Promise<boolean> {
  const changed = await tx.customer_order.updateMany({ where: { id: orderId, status: "PENDING_PAYMENT" }, data: { status: "CONFIRMED", version: { increment: 1 } } });
  if (changed.count !== 1) return false;
  await tx.order_status_history.create({ data: { order_id: orderId, from_status: "PENDING_PAYMENT", to_status: "CONFIRMED", note: "Paid" } });
  return true;
}
// The held pieces are now sold: they leave the stock and the hold ends, in one statement per row.
export async function consumeHeld(tx: Tx, orderId: string): Promise<void> {
  for (const r of await findHeld(tx, orderId)) {
    await tx.inventory.update({
      where: { location_id_variant_id: { location_id: r.location_id, variant_id: r.variant_id } },
      data: { on_hand: { decrement: r.quantity }, reserved: { decrement: r.quantity } },
    });
  }
  await tx.stock_reservation.updateMany({ where: { order_id: orderId, status: "HELD" }, data: { status: "CONSUMED" } });
}
// Written in the same transaction as the change it reports; Phase 5 publishes it.
export const addOutbox = (tx: Tx, orderId: string, eventType: string, payload: Prisma.InputJsonValue) =>
  tx.outbox.create({ data: { aggregate_id: orderId, event_type: eventType, payload } });
