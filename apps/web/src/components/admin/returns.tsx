"use client";

import Link from "next/link";
import { useAdminActionMutation, useAdminReturnsQuery } from "@/store/admin-api";
import { button, Problem } from "./shared";

const NEXT: Record<string, { label: string; step: string; body?: object }[]> = {
  REQUESTED: [
    { label: "Approve", step: "approve" },
    { label: "Reject", step: "reject" },
  ],
  APPROVED: [
    { label: "Received, back on sale", step: "receive", body: { restock: true } },
    { label: "Received, damaged", step: "receive", body: { restock: false } },
  ],
  RECEIVED: [{ label: "Refund", step: "refund" }],
};

export function AdminReturns() {
  const { data, error } = useAdminReturnsQuery(undefined, { refetchOnMountOrArgChange: true });
  const [act, acting] = useAdminActionMutation();
  return (
    <div className="space-y-3">
      <Problem error={error ?? acting.error} />
      {data?.returns.length === 0 && <p>No returns.</p>}
      <ul className="divide-y divide-gray-200 text-sm">
        {data?.returns.map((r) => (
          <li key={r.id} className="space-y-1 py-2">
            <p>
              <Link href={`/admin/orders/${r.orderNumber}`} className="underline">
                Order {r.orderNumber}
              </Link>{" "}
              · {r.quantity} × {r.name} · {r.status.toLowerCase()}
            </p>
            <p className="text-gray-700">{r.reason}</p>
            <div className="flex gap-2">
              {NEXT[r.status]?.map((n) => (
                <button key={n.label} type="button" className={button} disabled={acting.isLoading} onClick={() => act({ url: `/returns/${r.id}/${n.step}`, body: n.body })}>
                  {n.label}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
