"use client";

import Link from "next/link";
import { useLogoutMutation, useMeQuery } from "@/store/api";
import { OrderList } from "./order-list";
import { Wishlist } from "./wishlist";

// What is shown here is only convenience. The protection is in the API, which checks the cookie on every request.
export function AccountView() {
  const { data, isLoading, isError } = useMeQuery();
  const [logout, { isLoading: leaving }] = useLogoutMutation();

  if (isLoading) return <p>Loading…</p>;
  if (isError) return <p role="alert">Your account could not be loaded. Please try again.</p>;
  if (!data?.user)
    return (
      <p>
        You are not logged in.{" "}
        <Link href="/login?returnTo=/account" className="underline">
          Log in
        </Link>
      </p>
    );
  return (
    <div className="space-y-3">
      <p>
        <strong>{data.user.name}</strong> · {data.user.email}
      </p>
      <button type="button" disabled={leaving} onClick={() => logout()} className="rounded border border-gray-300 px-4 py-2">
        Log out
      </button>
      <OrderList />
      <Wishlist />
    </div>
  );
}
