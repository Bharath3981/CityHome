"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { formatMoney, monthlyExample } from "@/lib/money";
import type { Availability, Product } from "@/lib/types";
import { errorMessage, useAddItemMutation } from "@/store/api";
import { useAppDispatch } from "@/store/store";
import { noticeShown } from "@/store/ui";
import { DeliveryCheck } from "./delivery-check";
import { Price } from "./price";
import { WishButton } from "./wish-button";

type Stock = Availability["variants"] | "loading" | "unknown";

// The parts of the product page that change with the chosen color. The page itself is cached; the stock is asked for
// here, in the browser, so it is never old.
export function ProductView({ product }: Readonly<{ product: Product }>) {
  const [sku, setSku] = useState(product.variants[0]?.sku);
  const [stock, setStock] = useState<Stock>("loading");
  const [addItem, adding] = useAddItemMutation();
  const dispatch = useAppDispatch();
  const variant = product.variants.find((v) => v.sku === sku) ?? product.variants[0];

  useEffect(() => {
    const abort = new AbortController();
    fetch(`/api/v1/products/${product.number}/availability`, { signal: abort.signal })
      .then((res) => (res.ok ? (res.json() as Promise<Availability>) : Promise.reject(new Error(String(res.status)))))
      .then((data) => setStock(data.variants))
      .catch(() => {
        if (!abort.signal.aborted) setStock("unknown");
      });
    return () => abort.abort();
  }, [product.number]);

  if (!variant) return null;
  const mine = Array.isArray(stock) ? stock.find((s) => s.sku === variant.sku) : undefined;
  const message =
    stock === "loading" ? "Checking stock…" : !mine ? "Stock could not be checked" : !mine.available ? "Out of stock" : mine.lowStock ? "Only a few left" : "In stock";

  async function add(chosen: string) {
    const result = await addItem({ sku: chosen });
    if (!("error" in result)) dispatch(noticeShown(`${product.name} added to your cart`));
  }

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div className="self-start rounded-lg bg-stone-100">
        {variant.image && <Image src={variant.image.src} alt={variant.image.alt} width={800} height={600} unoptimized priority className="h-auto w-full" />}
      </div>
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">{product.name}</h1>
        <p className="text-sm text-gray-600">
          {product.brand} · SKU {variant.sku}
        </p>
        <Price {...variant} large />
        <p className="text-sm text-gray-700">
          Example: {formatMoney(monthlyExample(variant.priceMinor), variant.currency)} a month for 12 months. Not an offer of credit.
        </p>
        <fieldset>
          <legend className="mb-1 font-medium">Color: {variant.color}</legend>
          <div className="flex gap-2">
            {product.variants.map((v) => (
              <label key={v.sku} title={v.color} className="cursor-pointer">
                <input type="radio" name="color" value={v.sku} checked={v.sku === variant.sku} onChange={() => setSku(v.sku)} className="peer sr-only" />
                <span
                  className="block size-10 rounded border border-gray-300 peer-checked:ring-2 peer-checked:ring-gray-900 peer-checked:ring-offset-2 peer-focus-visible:outline-2"
                  style={{ backgroundColor: v.colorHex ?? "#ccc" }}
                />
                <span className="sr-only">{v.color}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <p role="status" className="text-sm font-medium">
          {message}
        </p>
        <button
          type="button"
          disabled={adding.isLoading || (!!mine && !mine.available)}
          onClick={() => add(variant.sku)}
          className="w-full rounded bg-gray-900 px-4 py-3 text-white disabled:bg-gray-300 disabled:text-gray-700"
        >
          {adding.isLoading ? "Adding…" : "Add to cart"}
        </button>
        {/* the error belongs to the color that was tried, not to the one now chosen */}
        {adding.error && adding.originalArgs?.sku === variant.sku && (
          <p role="alert" className="text-sm text-red-700">
            {errorMessage(adding.error)}
          </p>
        )}
        <WishButton sku={variant.sku} />
        <DeliveryCheck sku={variant.sku} />
        <p className="text-gray-800">{product.description}</p>
        <h2 className="text-lg font-semibold">Specifications</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {variant.size && (
            <>
              <dt className="text-gray-600">Width × height × depth</dt>
              <dd>
                {variant.size.widthIn} × {variant.size.heightIn} × {variant.size.depthIn} in.
              </dd>
            </>
          )}
          {Object.entries(product.specs).map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="text-gray-600">{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
