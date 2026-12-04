"use client";

import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { useSetWishMutation, useWishlistQuery } from "@/store/api";

export function Wishlist() {
  const { data, isError } = useWishlistQuery();
  const [setWish] = useSetWishMutation();
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">Wishlist</h2>
      {isError && <p role="alert">Your wishlist could not be loaded.</p>}
      {data?.items.length === 0 && <p>Nothing saved yet.</p>}
      <ul>
        {data?.items.map((i) => (
          <li key={i.sku}>
            <Link href={`/product/${i.productNumber}/${i.slug}`} className="underline">
              {i.name}
            </Link>{" "}
            · {i.color} · {formatMoney(i.priceMinor, i.currency)}{" "}
            <button type="button" onClick={() => setWish({ sku: i.sku, wanted: false })} className="text-sm underline" aria-label={`Remove ${i.name}, ${i.color}`}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
