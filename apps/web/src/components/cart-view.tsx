"use client";

import Image from "next/image";
import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { errorMessage, useCartQuery, useRemoveItemMutation, useSetQuantityMutation } from "@/store/api";

export function CartView() {
  const { data: cart, isLoading, isError, refetch } = useCartQuery(undefined, { refetchOnMountOrArgChange: true });
  const [setQuantity, quantityState] = useSetQuantityMutation();
  const [removeItem, removeState] = useRemoveItemMutation();
  const busy = quantityState.isLoading || removeState.isLoading;
  const error = quantityState.error ?? removeState.error;

  if (isLoading) return <p>Loading your cart…</p>;
  if (isError || !cart)
    return (
      <p role="alert">
        The cart could not be loaded.{" "}
        <button type="button" className="underline" onClick={() => refetch()}>
          Try again
        </button>
      </p>
    );
  if (!cart.lines.length)
    return (
      <p>
        Your cart is empty.{" "}
        <Link href="/" className="underline">
          Continue shopping
        </Link>
      </p>
    );

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_16rem]">
      <ul className="divide-y divide-gray-200">
        {cart.lines.map((line) => (
          <li key={line.sku} className="flex gap-4 py-4">
            {line.image && <Image src={line.image.src} alt={line.image.alt} width={120} height={90} unoptimized className="h-auto w-28 self-start rounded bg-stone-100" />}
            <div className="flex-1 space-y-1">
              <Link href={`/product/${line.productNumber}/${line.slug}`} className="font-medium hover:underline">
                {line.name}
              </Link>
              <p className="text-sm text-gray-600">
                {line.color} · {formatMoney(line.unitPriceMinor, cart.currency)} each
              </p>
              {!line.available && <p className="text-sm text-red-700">Not enough stock for this quantity.</p>}
              <div className="flex items-center gap-3 text-sm">
                <label>
                  Quantity{" "}
                  <select
                    aria-label={`Quantity of ${line.name}, ${line.color}`}
                    className="rounded border border-gray-300 px-2 py-1"
                    value={line.quantity}
                    disabled={busy}
                    onChange={(e) => setQuantity({ sku: line.sku, quantity: Number(e.target.value) })}
                  >
                    {Array.from({ length: 10 }, (_, i) => (
                      <option key={i + 1}>{i + 1}</option>
                    ))}
                  </select>
                </label>
                <button type="button" className="underline" disabled={busy} onClick={() => removeItem({ sku: line.sku })} aria-label={`Remove ${line.name}, ${line.color}`}>
                  Remove
                </button>
              </div>
            </div>
            <p className="font-medium">{formatMoney(line.lineTotalMinor, cart.currency)}</p>
          </li>
        ))}
      </ul>
      <aside className="space-y-3 self-start rounded border border-gray-200 p-4">
        <p className="flex justify-between font-semibold">
          <span>Subtotal</span>
          <span>{formatMoney(cart.subtotalMinor, cart.currency)}</span>
        </p>
        <p className="text-sm text-gray-600">Delivery and tax are added at checkout.</p>
        <Link href="/checkout" className="block w-full rounded bg-gray-900 px-4 py-3 text-center text-white">
          Checkout
        </Link>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {errorMessage(error)}
          </p>
        )}
      </aside>
    </div>
  );
}
