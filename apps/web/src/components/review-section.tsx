"use client";

import { useState } from "react";
import { errorMessage, useAddReviewMutation, useMeQuery, useReviewsQuery } from "@/store/api";

const stars = (n: number) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));

// Asked by the browser, so the cached product page does not have to be rebuilt for a new review.
export function ReviewSection({ number }: Readonly<{ number: number }>) {
  const { data, isError } = useReviewsQuery(number);
  const { data: me } = useMeQuery();
  const [add, adding] = useAddReviewMutation();
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");

  return (
    <section className="mt-10 max-w-2xl space-y-3">
      <h2 className="text-lg font-semibold">Reviews</h2>
      {isError && <p role="alert">Reviews could not be loaded.</p>}
      {data && data.count === 0 && <p>No reviews yet.</p>}
      {data && data.average !== null && (
        <p>
          <span aria-hidden="true">{stars(data.average)}</span> {data.average} out of 5 ({data.count})
        </p>
      )}
      <ul className="divide-y divide-gray-200">
        {data?.reviews.map((r) => (
          <li key={r.id} className="py-2">
            <p className="text-sm text-gray-600">
              <span aria-label={`${r.rating} out of 5`}>{stars(r.rating)}</span> · {r.author}
            </p>
            <p>{r.body}</p>
          </li>
        ))}
      </ul>
      {adding.data ? (
        <p role="status">{adding.data.message}</p>
      ) : (
        me?.user && (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              add({ number, rating, body });
            }}
          >
            <label className="block text-sm">
              Rating{" "}
              <select value={rating} onChange={(e) => setRating(Number(e.target.value))} className="rounded border border-gray-300 p-1">
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Your review
              <textarea required minLength={10} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} className="block w-full rounded border border-gray-300 p-2" />
            </label>
            <button type="submit" disabled={adding.isLoading} className="rounded border border-gray-300 px-4 py-2">
              Send review
            </button>
            {adding.error && (
              <p role="alert" className="text-sm text-red-700">
                {errorMessage(adding.error)}
              </p>
            )}
          </form>
        )
      )}
    </section>
  );
}
