"use client";

import { useAdminActionMutation, useAdminReviewsQuery } from "@/store/admin-api";
import { button, Problem } from "./shared";

export function AdminReviews() {
  const { data, error } = useAdminReviewsQuery(undefined, { refetchOnMountOrArgChange: true });
  const [act, acting] = useAdminActionMutation();
  return (
    <div className="space-y-3">
      <Problem error={error ?? acting.error} />
      {data?.reviews.length === 0 && <p>No reviews are waiting.</p>}
      <ul className="divide-y divide-gray-200 text-sm">
        {data?.reviews.map((r) => (
          <li key={r.id} className="space-y-1 py-2">
            <p>
              {r.product} · {r.rating}/5 · {r.author}
            </p>
            <p className="text-gray-700">{r.body}</p>
            <div className="flex gap-2">
              <button type="button" className={button} disabled={acting.isLoading} onClick={() => act({ url: `/reviews/${r.id}/approve` })}>
                Approve
              </button>
              <button type="button" className={button} disabled={acting.isLoading} onClick={() => act({ url: `/reviews/${r.id}`, method: "DELETE" })}>
                Reject
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
