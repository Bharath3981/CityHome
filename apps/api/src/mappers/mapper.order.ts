import type { OrderDto } from "../dtos/dto.checkout.js";
import type { OrderRow } from "../repos/repo.order.js";
import { dayText } from "../services/service.date.js";
import { returnable } from "./mapper.admin.js";

export function toOrderDto(row: OrderRow): OrderDto {
  const held = row.stock_reservation.find((r) => r.status === "HELD");
  return {
    number: Number(row.number),
    status: row.status,
    fulfilment: row.fulfilment,
    email: row.email,
    date: dayText(row.promised_date),
    heldUntil: row.status === "PENDING_PAYMENT" ? (held?.expires_at?.toISOString() ?? null) : null,
    lines: row.order_item.map((i) => ({
      sku: i.sku,
      name: i.name,
      quantity: i.quantity,
      unitPriceMinor: Number(i.unit_price_minor),
      lineTotalMinor: Number(i.line_total_minor),
      returnable: returnable(row, i),
    })),
    returns: row.order_item.flatMap((i) => i.return_request.map((r) => ({ sku: i.sku, quantity: r.quantity, status: r.status }))),
    subtotalMinor: Number(row.subtotal_minor),
    deliveryMinor: Number(row.delivery_minor),
    taxMinor: Number(row.tax_minor),
    totalMinor: Number(row.total_minor),
    currency: row.currency,
  };
}
