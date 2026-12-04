"use client";

import Link from "next/link";
import { useCartQuery, useMeQuery } from "@/store/api";
import { useAppDispatch, useAppSelector } from "@/store/store";
import { noticeClosed } from "@/store/ui";

// Per-visitor parts of the header. They are filled in by the browser, so the pages themselves can stay cached for all.
export function HeaderAccount() {
  const { data: me } = useMeQuery();
  const { data: cart } = useCartQuery();
  const notice = useAppSelector((state) => state.ui.notice);
  const dispatch = useAppDispatch();
  const count = cart?.count ?? 0;

  return (
    <div className="flex justify-end gap-4 text-sm">
      <Link href={me?.user ? "/account" : "/login"} className="hover:underline">
        {me?.user ? me.user.name : "Log in"}
      </Link>
      {me?.user && me.user.role !== "CUSTOMER" && (
        <Link href="/admin" className="hover:underline">
          Admin
        </Link>
      )}
      <Link href="/cart" className="hover:underline" aria-label={`Cart, ${count} ${count === 1 ? "item" : "items"}`}>
        Cart ({count})
      </Link>
      {notice && (
        <div role="status" className="fixed right-4 bottom-4 z-10 flex gap-3 rounded bg-gray-900 px-4 py-3 text-white shadow-lg">
          <span>{notice}</span>
          <Link href="/cart" className="underline" onClick={() => dispatch(noticeClosed())}>
            View cart
          </Link>
          <button type="button" aria-label="Close" onClick={() => dispatch(noticeClosed())}>
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
