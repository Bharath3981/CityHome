"use client";

import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { useOrdersQuery } from "@/store/api";
import { STATUS } from "@/lib/status";

export function OrderList() {
  const { data, isLoading, isError } = useOrdersQuery(undefined, { refetchOnMountOrArgChange: true });
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">Your orders</h2>
      {isLoading && <p>Loading…</p>}
      {isError && <p role="alert">Your orders could not be loaded.</p>}
      {data?.orders.length === 0 && <p>No orders yet.</p>}
      <ul>
        {data?.orders.map((o) => (
          <li key={o.number}>
            <Link href={`/orders/${o.number}`} className="underline">
              Order {o.number}
            </Link>{" "}
            · {formatMoney(o.totalMinor, o.currency)} · {STATUS[o.status] ?? o.status}
          </li>
        ))}
      </ul>
    </section>
  );
}
