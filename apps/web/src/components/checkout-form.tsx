"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { formatDay } from "@/lib/day";
import { formatMoney } from "@/lib/money";
import type { CheckoutRequest, Destination } from "@/lib/types";
import { errorMessage, useCartQuery, useCheckoutMutation, useMeQuery, useQuoteQuery, useShowroomsQuery } from "@/store/api";
import { useAppDispatch, useAppSelector } from "@/store/store";
import { postalCodeChosen } from "@/store/ui";
import { Totals } from "./totals";

const input = "mt-1 w-full rounded border border-gray-300 px-3 py-2";

export function CheckoutForm() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const zip = useAppSelector((s) => s.ui.postalCode);
  const [typedZip, setTypedZip] = useState(zip);
  const [fulfilment, setFulfilment] = useState<"DELIVERY" | "PICKUP">("DELIVERY");
  const [storeId, setStoreId] = useState("");
  const { data: me } = useMeQuery();
  const cart = useCartQuery(undefined, { refetchOnMountOrArgChange: true });
  const showrooms = useShowroomsQuery(undefined, { skip: fulfilment !== "PICKUP" });
  const [checkout, sending] = useCheckoutMutation();

  const destination: Destination | null =
    fulfilment === "PICKUP" ? (storeId ? { fulfilment, storeId } : null) : /^\d{5}$/.test(typedZip) ? { fulfilment, postalCode: typedZip } : null;
  const quote = useQuoteQuery(destination!, { skip: !destination, refetchOnMountOrArgChange: true });
  // currentData, not data: never show or accept the total of the previous ZIP code
  const amounts = destination ? quote.currentData : undefined;

  // The same request keeps the same Idempotency-Key, so a second click or a retry cannot make a second order.
  const attempt = useRef({ body: "", key: "" });

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!amounts) return;
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const common = { email: me?.user ? undefined : value("email"), expectedTotalMinor: amounts.totalMinor };
    const body: CheckoutRequest =
      fulfilment === "PICKUP"
        ? { fulfilment, storeId, ...common }
        : {
            fulfilment,
            address: { name: value("name"), line1: value("line1"), line2: value("line2") || undefined, city: value("city"), state: value("state"), postalCode: typedZip, phone: value("phone") },
            ...common,
          };
    const text = JSON.stringify(body);
    if (attempt.current.body !== text) attempt.current = { body: text, key: crypto.randomUUID() };
    const result = await checkout({ key: attempt.current.key, body });
    if ("data" in result && result.data) router.push(`/orders/${result.data.number}`);
    else void quote.refetch(); // the price or the stock may have changed
  }

  if (cart.isLoading) return <p>Loading…</p>;
  if (!cart.data?.lines.length)
    return (
      <p>
        Your cart is empty.{" "}
        <Link href="/" className="underline">
          Continue shopping
        </Link>
      </p>
    );

  const field = (label: string, name: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      {label}
      <input name={name} required className={input} {...props} />
    </label>
  );

  return (
    <form onSubmit={submit} className="grid gap-8 md:grid-cols-[1fr_18rem]">
      <div className="space-y-4">
        {!me?.user && field("Email", "email", { type: "email", autoComplete: "email" })}
        <fieldset className="flex gap-6">
          <legend className="font-medium">How do you want it?</legend>
          {(["DELIVERY", "PICKUP"] as const).map((f) => (
            <label key={f}>
              <input type="radio" name="fulfilment" checked={fulfilment === f} onChange={() => setFulfilment(f)} /> {f === "DELIVERY" ? "Home delivery" : "Pick up in a showroom"}
            </label>
          ))}
        </fieldset>
        {fulfilment === "DELIVERY" ? (
          <>
            {field("Full name", "name", { autoComplete: "name" })}
            {field("Address", "line1", { autoComplete: "address-line1" })}
            {field("Apartment, suite (optional)", "line2", { autoComplete: "address-line2", required: false })}
            {field("City", "city", { autoComplete: "address-level2" })}
            {field("State (two letters)", "state", { autoComplete: "address-level1", pattern: "[A-Za-z]{2}", maxLength: 2 })}
            {field("ZIP code", "zip", {
              autoComplete: "postal-code",
              inputMode: "numeric",
              pattern: "\\d{5}",
              value: typedZip,
              onChange: (e) => {
                setTypedZip(e.target.value);
                if (/^\d{5}$/.test(e.target.value)) dispatch(postalCodeChosen(e.target.value));
              },
            })}
            {field("Phone", "phone", { type: "tel", autoComplete: "tel" })}
          </>
        ) : (
          <label className="block">
            Showroom
            <select value={storeId} onChange={(e) => setStoreId(e.target.value)} required className={input}>
              <option value="">Choose a showroom</option>
              {showrooms.data?.stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.postalCode})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <aside aria-label="Order summary" className="space-y-3 self-start rounded border border-gray-200 p-4">
        <h2 className="font-semibold">Summary</h2>
        <ul className="text-sm">
          {cart.data.lines.map((l) => (
            <li key={l.sku}>
              {l.quantity} × {l.name} ({l.color})
            </li>
          ))}
        </ul>
        {!destination && <p className="text-sm text-gray-600">Enter a ZIP code or choose a showroom to see the total.</p>}
        {destination && quote.isError && (
          <p role="alert" className="text-sm text-red-700">
            {errorMessage(quote.error)}
          </p>
        )}
        {amounts && (
          <>
            <Totals amounts={amounts} />
            <p className="text-sm">
              {fulfilment === "DELIVERY" ? "Delivery" : "Ready for pickup"}: {formatDay(amounts.date)}
            </p>
          </>
        )}
        {sending.error && (
          <p role="alert" className="text-sm text-red-700">
            {errorMessage(sending.error)}
          </p>
        )}
        <button type="submit" disabled={!amounts || sending.isLoading} className="w-full rounded bg-gray-900 px-4 py-3 text-white disabled:bg-gray-300 disabled:text-gray-700">
          {sending.isLoading ? "Placing order…" : amounts ? `Place order, ${formatMoney(amounts.totalMinor, amounts.currency)}` : "Place order"}
        </button>
        <p className="text-xs text-gray-600">Demo: nothing is charged and nothing is sent.</p>
      </aside>
    </form>
  );
}
