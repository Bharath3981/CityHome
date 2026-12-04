"use client";

import { useEffect } from "react";
import { formatDay } from "@/lib/day";
import { formatMoney } from "@/lib/money";
import { api, errorMessage, useCancelOrderMutation, useOrderQuery } from "@/store/api";
import { useAppDispatch } from "@/store/store";
import { PaymentSection } from "./payment-section";
import { Totals } from "./totals";

export const STATUS: Record<string, string> = { PENDING_PAYMENT: "Waiting for payment", CANCELLED: "Cancelled", CONFIRMED: "Confirmed" };

// returned: Stripe sent the browser back. That is not proof of payment; we wait until the server has heard it from Stripe.
export function OrderView({ number, returned }: Readonly<{ number: number; returned?: string }>) {
  const dispatch = useAppDispatch();
  const known = api.endpoints.order.useQueryState(number).data?.status;
  const waiting = returned === "succeeded" && known === "PENDING_PAYMENT";
  const { data: order, isLoading, isError, error } = useOrderQuery(number, { refetchOnMountOrArgChange: true, pollingInterval: waiting ? 2000 : 0 });
  const [cancel, cancelling] = useCancelOrderMutation();

  const confirmed = order?.status === "CONFIRMED";
  useEffect(() => {
    if (confirmed) dispatch(api.util.invalidateTags(["Cart"])); // the server emptied the cart
  }, [confirmed, dispatch]);

  if (isLoading) return <p>Loading…</p>;
  if (isError || !order) return <p role="alert">{errorMessage(error)}</p>;

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-2xl font-semibold">Order {order.number}</h1>
      <p role="status" className="font-medium">
        {STATUS[order.status] ?? order.status}
      </p>
      {waiting && <p>Your payment was sent. Waiting for the confirmation…</p>}
      {returned === "failed" && order.status === "PENDING_PAYMENT" && <p role="alert">The payment did not go through. You can try again.</p>}
      {order.heldUntil && !waiting && (
        <p className="text-sm">Your items are held until {new Date(order.heldUntil).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}.</p>
      )}
      <p className="text-sm">
        {order.fulfilment === "DELIVERY" ? "Delivery" : "Pickup"} on {formatDay(order.date)} · {order.email}
      </p>
      <ul className="divide-y divide-gray-200">
        {order.lines.map((l) => (
          <li key={l.sku} className="flex justify-between py-2">
            <span>
              {l.quantity} × {l.name}
            </span>
            <span>{formatMoney(l.lineTotalMinor, order.currency)}</span>
          </li>
        ))}
      </ul>
      <Totals amounts={order} />
      {order.status === "PENDING_PAYMENT" && !waiting && <PaymentSection number={order.number} totalMinor={order.totalMinor} currency={order.currency} />}
      {order.status === "PENDING_PAYMENT" && (
        <button type="button" disabled={cancelling.isLoading} onClick={() => cancel(order.number)} className="rounded border border-gray-300 px-4 py-2">
          Cancel order
        </button>
      )}
      {cancelling.error && (
        <p role="alert" className="text-sm text-red-700">
          {errorMessage(cancelling.error)}
        </p>
      )}
    </div>
  );
}
