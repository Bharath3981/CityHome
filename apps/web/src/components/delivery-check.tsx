"use client";

import { useState } from "react";
import { formatDay } from "@/lib/day";
import { formatMoney } from "@/lib/money";
import { errorMessage, useEstimateQuery, useStoresQuery } from "@/store/api";
import { useAppDispatch, useAppSelector } from "@/store/store";
import { postalCodeChosen } from "@/store/ui";

// "When can I have it?" Asked in the browser, per visitor, so the product page itself stays cached.
export function DeliveryCheck({ sku }: Readonly<{ sku: string }>) {
  const postalCode = useAppSelector((s) => s.ui.postalCode);
  const dispatch = useAppDispatch();
  const [showStores, setShowStores] = useState(false);
  const estimate = useEstimateQuery({ postalCode, sku }, { skip: !postalCode, refetchOnMountOrArgChange: true });
  const stores = useStoresQuery({ sku }, { skip: !showStores, refetchOnMountOrArgChange: true });
  const result = estimate.currentData;

  return (
    <section aria-label="Delivery and pickup" className="space-y-2 rounded border border-gray-200 p-3 text-sm">
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          dispatch(postalCodeChosen(String(new FormData(event.currentTarget).get("zip"))));
        }}
      >
        <label className="flex-1">
          Delivery ZIP code
          <input name="zip" defaultValue={postalCode} required pattern="\d{5}" inputMode="numeric" autoComplete="postal-code" className="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
        </label>
        <button type="submit" className="rounded border border-gray-900 px-4 py-2">
          Check
        </button>
      </form>
      <p role="alert" className="font-medium">
        {estimate.isError && errorMessage(estimate.error)}
        {result?.deliverable === true && `Delivery from ${formatDay(result.date)}, fee ${formatMoney(result.feeMinor, "USD")}`}
        {result?.deliverable === false && result.reason}
      </p>
      <button type="button" className="underline" aria-expanded={showStores} onClick={() => setShowStores((v) => !v)}>
        See it in a showroom
      </button>
      {showStores && (
        <ul>
          {stores.isFetching && <li>Looking…</li>}
          {stores.isError && <li>Showrooms could not be checked.</li>}
          {stores.currentData?.stores.map((s) => (
            <li key={s.id}>
              {s.name} ({s.postalCode}): {s.available ? `pickup from ${formatDay(s.readyDate)}` : "not there"}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
