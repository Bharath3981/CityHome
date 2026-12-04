// Staff work on paid orders: prepare, ship (in parts), deliver, cancel with a refund.
// Each action is one transaction that locks the order, changes it, and writes the audit log and the outbox.
import type { order_status } from "@prisma/client";
import { paymentGateway } from "../adapters/adapter.payment.js";
import { AppError, NotFoundError } from "../errors/error.app.js";
import { toAdminOrder, toAdminOrderRow } from "../mappers/mapper.admin.js";
import * as adminRepo from "../repos/repo.admin.js";
import * as deliveryRepo from "../repos/repo.delivery.js";
import * as orderRepo from "../repos/repo.order.js";

const noOrder = () => new NotFoundError("There is no such order.");
const wrongState = (message: string) => new AppError(409, "WRONG_STATE", message);
const PAGE = 20;

export async function listOrders(status: order_status | undefined, before: number | undefined) {
  const rows = await adminRepo.listOrders(status, before, PAGE + 1);
  const orders = rows.slice(0, PAGE).map(toAdminOrderRow);
  return { orders, nextBefore: rows.length > PAGE ? orders[orders.length - 1]!.number : null };
}

export async function getOrder(number: number) {
  const order = await adminRepo.findOrder(number);
  if (!order) throw noOrder();
  return toAdminOrder(order);
}

async function change(number: number, work: (tx: Parameters<Parameters<typeof adminRepo.transaction>[0]>[0], order: adminRepo.FullOrder) => Promise<void>) {
  await adminRepo.transaction(async (tx) => {
    const order = await adminRepo.lockOrder(tx, number);
    if (!order) throw noOrder();
    await work(tx, order);
  });
  return getOrder(number);
}

export const prepare = (number: number, staffId: string) =>
  change(number, async (tx, order) => {
    if (order.status !== "CONFIRMED") throw wrongState("Only a confirmed order can be prepared.");
    await adminRepo.setStatus(tx, order, "PREPARING", staffId, "Being prepared");
    await adminRepo.audit(tx, staffId, "order.prepare", "order", String(number));
  });

const shippedOf = (item: adminRepo.FullOrder["order_item"][number]) => item.shipment_item.reduce((sum, s) => sum + s.quantity, 0);

export const ship = (number: number, items: { sku: string; quantity: number }[], staffId: string) =>
  change(number, async (tx, order) => {
    if (order.status !== "PREPARING" && order.status !== "PARTIALLY_SHIPPED") throw wrongState("Prepare the order first.");
    const picked = items.map(({ sku, quantity }) => {
      const item = order.order_item.find((i) => i.sku === sku);
      if (!item || quantity > item.quantity - shippedOf(item)) throw new AppError(409, "TOO_MANY", `Not that many of ${sku} are waiting to be shipped.`);
      return { itemId: item.id, quantity };
    });
    await adminRepo.createShipment(tx, order.id, order.promised_date, picked);
    const left = order.order_item.reduce((sum, i) => sum + i.quantity - shippedOf(i), 0) - picked.reduce((sum, p) => sum + p.quantity, 0);
    await adminRepo.setStatus(tx, order, left > 0 ? "PARTIALLY_SHIPPED" : "SHIPPED", staffId, "Shipped");
    await orderRepo.addOutbox(tx, order.id, "order.shipped", {});
    await adminRepo.audit(tx, staffId, "order.ship", "order", String(number), { items });
  });

export async function deliver(shipmentId: string, staffId: string) {
  const shipment = await adminRepo.findShipment(shipmentId);
  if (!shipment) throw new NotFoundError("There is no such shipment.");
  return change(Number(shipment.customer_order.number), async (tx, order) => {
    const mine = order.shipment.find((s) => s.id === shipmentId)!;
    if (mine.delivered_at) throw wrongState("This shipment is already delivered.");
    await adminRepo.markDelivered(tx, shipmentId);
    if (order.status === "SHIPPED" && order.shipment.every((s) => s.id === shipmentId || s.delivered_at)) {
      await adminRepo.setStatus(tx, order, "DELIVERED", staffId, "Delivered");
      await orderRepo.addOutbox(tx, order.id, "order.delivered", {});
    }
    await adminRepo.audit(tx, staffId, "shipment.deliver", "order", String(order.number), { shipmentId });
  });
}

// Cancel a paid order that has not left: refund, goods back on the shelf, delivery place freed.
// Stripe is called while the order is locked. Its idempotency key makes a retry give back the money only once.
export const cancel = (number: number, staffId: string) =>
  change(number, async (tx, order) => {
    if ((order.status !== "CONFIRMED" && order.status !== "PREPARING") || order.shipment.length) throw wrongState("Only a paid order that has not been shipped can be cancelled.");
    const payment = order.payment.find((p) => p.status === "SUCCEEDED");
    const gateway = paymentGateway();
    if (!payment || !gateway) throw new AppError(503, "CANNOT_REFUND", "The payment cannot be refunded here.");
    const amount = Number(payment.amount_minor - payment.refunded_minor);
    if (amount > 0) {
      const refund = await gateway.refund(payment.stripe_payment_intent_id, { amountMinor: amount, key: `cancel-${order.id}` });
      await adminRepo.addRefund(tx, payment.id, amount, refund.id, "Order cancelled by staff", staffId, null);
    }
    for (const r of order.stock_reservation.filter((r) => r.status === "CONSUMED")) await adminRepo.restock(tx, r.location_id, r.variant_id, r.quantity);
    if (order.fulfilment === "DELIVERY") await deliveryRepo.freeDay(tx, order.location_id, order.promised_date);
    await adminRepo.setStatus(tx, order, "CANCELLED", staffId, "Cancelled by staff and refunded");
    await orderRepo.addOutbox(tx, order.id, "order.cancelled_refunded", {});
    await adminRepo.audit(tx, staffId, "order.cancel", "order", String(number), { refundedMinor: amount });
  });

export async function auditLog() {
  return (await adminRepo.listAudit(100)).map((a) => ({ id: Number(a.id), at: a.at.toISOString(), who: a.app_user?.email ?? "system", action: a.action, entity: a.entity, entityId: a.entity_id, detail: a.detail }));
}
