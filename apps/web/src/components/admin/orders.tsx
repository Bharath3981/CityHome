"use client";

import Link from "next/link";
import { useState } from "react";
import { formatDay } from "@/lib/day";
import { formatMoney } from "@/lib/money";
import { useAdminOrdersQuery } from "@/store/admin-api";
import { STATUS } from "@/lib/status";
import { button, Problem } from "./shared";

export function AdminOrders() {
  const [status, setStatus] = useState("");
  const [before, setBefore] = useState<number>();
  const { data, error } = useAdminOrdersQuery({ status: status || undefined, before }, { refetchOnMountOrArgChange: true });
  return (
    <div className="space-y-3">
      <label className="text-sm">
        Status{" "}
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setBefore(undefined);
          }}
          className="rounded border border-gray-300 p-1"
        >
          <option value="">All</option>
          {Object.entries(STATUS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <Problem error={error} />
      <table className="w-full text-left text-sm">
        <thead>
          <tr>
            <th scope="col">Order</th>
            <th scope="col">Status</th>
            <th scope="col">Buyer</th>
            <th scope="col">Date</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {data?.orders.map((o) => (
            <tr key={o.number} className="border-t border-gray-200">
              <td className="py-1">
                <Link href={`/admin/orders/${o.number}`} className="underline">
                  {o.number}
                </Link>
              </td>
              <td>{STATUS[o.status] ?? o.status}</td>
              <td>{o.email}</td>
              <td>{formatDay(o.date)}</td>
              <td>{formatMoney(o.totalMinor, o.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex gap-2">
        {before && (
          <button type="button" className={button} onClick={() => setBefore(undefined)}>
            Newest
          </button>
        )}
        {data?.nextBefore && (
          <button type="button" className={button} onClick={() => setBefore(data.nextBefore!)}>
            Older
          </button>
        )}
      </div>
    </div>
  );
}
