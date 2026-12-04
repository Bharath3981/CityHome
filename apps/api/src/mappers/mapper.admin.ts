import type { customer_order } from "@prisma/client";
import type { FullOrder } from "../repos/repo.admin.js";
import { dayText } from "../services/service.date.js";

const RETURN_DAYS = 30;
type Item = FullOrder["order_item"][number];

// Delivered pieces, less those already in a return that was not rejected. Open for 30 days from the last delivery.
export function returnable(order: { shipment: { id: string; delivered_at: Date | null }[] }, item: Item, now = new Date()): number {
  const delivered = new Map(order.shipment.filter((s) => s.delivered_at).map((s) => [s.id, s.delivered_at!]));
  const inTime = item.shipment_item.filter((s) => {
    const at = delivered.get(s.shipment_id);
    return at && now.getTime() - at.getTime() <= RETURN_DAYS * 86_400_000;
  });
  const returned = item.return_request.filter((r) => r.status !== "REJECTED").reduce((sum, r) => sum + r.quantity, 0);
  return Math.max(0, inTime.reduce((sum, s) => sum + s.quantity, 0) - returned);
}

export const toAdminOrderRow = (o: customer_order) => ({
  number: Number(o.number),
  status: o.status,
  fulfilment: o.fulfilment,
  email: o.email,
  totalMinor: Number(o.total_minor),
  currency: o.currency,
  date: dayText(o.promised_date),
  placedAt: o.placed_at.toISOString(),
});

export const toAdminOrder = (o: FullOrder) => ({
  ...toAdminOrderRow(o),
  address: o.delivery_address,
  refundedMinor: o.payment.reduce((sum, p) => sum + Number(p.refunded_minor), 0),
  lines: o.order_item.map((i) => ({ sku: i.sku, name: i.name, quantity: i.quantity, shipped: i.shipment_item.reduce((sum, s) => sum + s.quantity, 0) })),
  shipments: o.shipment.map((s) => ({
    id: s.id,
    shippedAt: s.shipped_at?.toISOString() ?? null,
    deliveredAt: s.delivered_at?.toISOString() ?? null,
    lines: s.shipment_item.map((si) => ({ sku: o.order_item.find((i) => i.id === si.order_item_id)!.sku, quantity: si.quantity })),
  })),
  history: o.order_status_history.map((h) => ({ status: h.to_status, note: h.note, at: h.changed_at.toISOString() })),
});
