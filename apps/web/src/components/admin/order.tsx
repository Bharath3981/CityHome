"use client";

import { formatMoney } from "@/lib/money";
import { useAdminActionMutation, useAdminOrderQuery } from "@/store/admin-api";
import { STATUS } from "@/lib/status";
import { button, Problem } from "./shared";

export function AdminOrderDetail({ number }: Readonly<{ number: number }>) {
  const { data: order, error } = useAdminOrderQuery(number, { refetchOnMountOrArgChange: true });
  const [act, acting] = useAdminActionMutation();
  if (error) return <Problem error={error} />;
  if (!order) return <p>Loading…</p>;

  const waiting = order.lines.map((l) => ({ sku: l.sku, quantity: l.quantity - l.shipped })).filter((l) => l.quantity > 0);
  const canShip = order.status === "PREPARING" || order.status === "PARTIALLY_SHIPPED";
  const canCancel = (order.status === "CONFIRMED" || order.status === "PREPARING") && !order.shipments.length;

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">
        Order {order.number}: {STATUS[order.status] ?? order.status}
      </h2>
      <p className="text-sm">
        {order.email} · {formatMoney(order.totalMinor, order.currency)}
        {order.refundedMinor > 0 && ` · refunded ${formatMoney(order.refundedMinor, order.currency)}`}
      </p>
      <ul className="text-sm">
        {order.lines.map((l) => (
          <li key={l.sku}>
            {l.quantity} × {l.name} ({l.sku}), shipped {l.shipped}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        {order.status === "CONFIRMED" && (
          <button type="button" className={button} disabled={acting.isLoading} onClick={() => act({ url: `/orders/${number}/prepare` })}>
            Start preparing
          </button>
        )}
        {canShip &&
          waiting.map((l) => (
            <button key={l.sku} type="button" className={button} disabled={acting.isLoading} onClick={() => act({ url: `/orders/${number}/shipments`, body: { items: [l] } })}>
              Ship {l.quantity} × {l.sku}
            </button>
          ))}
        {canCancel && (
          <button
            type="button"
            className={button}
            disabled={acting.isLoading}
            onClick={() => window.confirm("Cancel this order and refund the buyer?") && act({ url: `/orders/${number}/cancel` })}
          >
            Cancel and refund
          </button>
        )}
      </div>
      <Problem error={acting.error} />
      <ul className="space-y-1 text-sm">
        {order.shipments.map((s, index) => (
          <li key={s.id}>
            Shipment {index + 1}: {s.lines.map((l) => `${l.quantity} × ${l.sku}`).join(", ")}{" "}
            {s.deliveredAt ? (
              "(delivered)"
            ) : (
              <button type="button" className={button} disabled={acting.isLoading} onClick={() => act({ url: `/shipments/${s.id}/delivered` })}>
                Mark delivered
              </button>
            )}
          </li>
        ))}
      </ul>
      <h3 className="font-medium">History</h3>
      <ul className="text-sm text-gray-700">
        {order.history.map((h, index) => (
          <li key={index}>
            {new Date(h.at).toLocaleString("en-US")}: {h.note ?? h.status}
          </li>
        ))}
      </ul>
    </div>
  );
}
