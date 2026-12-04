"use client";

import Link from "next/link";
import { errorMessage, useMeQuery, useSetWishMutation, useWishlistQuery } from "@/store/api";

export function WishButton({ sku }: Readonly<{ sku: string }>) {
  const { data: me } = useMeQuery();
  const { data } = useWishlistQuery(undefined, { skip: !me?.user });
  const [setWish, saving] = useSetWishMutation();

  if (!me?.user)
    return (
      <p className="text-sm">
        <Link href="/login" className="underline">
          Log in
        </Link>{" "}
        to save this to your wishlist.
      </p>
    );
  const saved = data?.items.some((i) => i.sku === sku) ?? false;
  return (
    <div>
      <button type="button" aria-pressed={saved} disabled={saving.isLoading} onClick={() => setWish({ sku, wanted: !saved })} className="rounded border border-gray-300 px-4 py-2">
        {saved ? "♥ Saved to wishlist" : "♡ Save to wishlist"}
      </button>
      {saving.error && (
        <p role="alert" className="text-sm text-red-700">
          {errorMessage(saving.error)}
        </p>
      )}
    </div>
  );
}
