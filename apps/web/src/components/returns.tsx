"use client";

import { useState } from "react";
import type { Order } from "@/lib/types";
import { errorMessage, useRequestReturnMutation } from "@/store/api";

function ReturnForm({ number, line }: Readonly<{ number: number; line: Order["lines"][number] }>) {
  const [send, sending] = useRequestReturnMutation();
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState("");
  return (
    <form
      className="flex flex-wrap items-end gap-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        send({ number, sku: line.sku, quantity, reason });
      }}
    >
      <span className="basis-full">{line.name}</span>
      <label>
        Quantity
        <input type="number" min={1} max={line.returnable} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="block w-20 rounded border border-gray-300 p-1" />
      </label>
      <label className="grow">
        Reason
        <input required minLength={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="block w-full rounded border border-gray-300 p-1" />
      </label>
      <button type="submit" disabled={sending.isLoading} className="rounded border border-gray-300 px-3 py-1">
        Return
      </button>
      {sending.error && (
        <p role="alert" className="basis-full text-red-700">
          {errorMessage(sending.error)}
        </p>
      )}
    </form>
  );
}

export function Returns({ order }: Readonly<{ order: Order }>) {
  const open = order.lines.filter((l) => l.returnable > 0);
  if (!open.length && !order.returns.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">Returns</h2>
      <ul className="text-sm">
        {order.returns.map((r, index) => (
          <li key={index}>
            {r.quantity} × {r.sku}: {r.status.toLowerCase()}
          </li>
        ))}
      </ul>
      {open.map((l) => (
        <ReturnForm key={l.sku} number={order.number} line={l} />
      ))}
    </section>
  );
}
