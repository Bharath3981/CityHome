"use client";

import { useState } from "react";
import { useAdminActionMutation, useAdminProductsQuery, useImportCsvMutation, type AdminProduct } from "@/store/admin-api";
import { button, Problem } from "./shared";

const input = "w-24 rounded border border-gray-300 p-1";

function Variant({ variant }: Readonly<{ variant: AdminProduct["variants"][number] }>) {
  const [act, acting] = useAdminActionMutation();
  const [price, setPrice] = useState((variant.priceMinor / 100).toFixed(2));
  const [stock, setStock] = useState(variant.stock.map((s) => String(s.onHand)));
  return (
    <li className="space-y-1 py-1">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          // money travels as whole cents
          act({ url: `/variants/${variant.sku}`, method: "PATCH", body: { priceMinor: Math.round(Number(price) * 100) } });
        }}
      >
        <span className="w-56">
          {variant.sku} · {variant.color}
        </span>
        <label>
          Price $ <input inputMode="decimal" required pattern="\d+(\.\d{1,2})?" value={price} onChange={(e) => setPrice(e.target.value)} className={input} aria-label={`Price of ${variant.sku}`} />
        </label>
        <button type="submit" className={button} disabled={acting.isLoading}>
          Save price
        </button>
      </form>
      {variant.stock.map((s, index) => (
        <form
          key={s.locationId}
          className="flex flex-wrap items-center gap-2 pl-4"
          onSubmit={(e) => {
            e.preventDefault();
            act({ url: `/variants/${variant.sku}/stock`, method: "PUT", body: { locationId: s.locationId, onHand: Number(stock[index]) } });
          }}
        >
          <span className="w-52">
            {s.location} (held {s.reserved})
          </span>
          <input
            type="number"
            min={0}
            required
            value={stock[index]}
            onChange={(e) => setStock(stock.map((v, i) => (i === index ? e.target.value : v)))}
            className={input}
            aria-label={`Stock of ${variant.sku} at ${s.location}`}
          />
          <button type="submit" className={button} disabled={acting.isLoading}>
            Save stock
          </button>
        </form>
      ))}
      <Problem error={acting.error} />
    </li>
  );
}

function CsvImport() {
  const [send, sending] = useImportCsvMutation();
  const [csv, setCsv] = useState("sku,price_minor,compare_at_minor,on_hand\n");
  // "Import" works only for exactly the text that was checked
  const checked = sending.data && !sending.data.applied && !sending.data.errors.length && sending.originalArgs?.csv === csv;
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">Import prices and stock</h2>
      <label className="block text-sm">
        CSV (prices in cents; an empty cell changes nothing)
        <textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={5} className="block w-full rounded border border-gray-300 p-2 font-mono" />
      </label>
      <div className="flex gap-2">
        <button type="button" className={button} disabled={sending.isLoading} onClick={() => send({ csv, dryRun: true })}>
          Check
        </button>
        <button type="button" className={button} disabled={sending.isLoading || !checked} onClick={() => send({ csv, dryRun: false })}>
          Import
        </button>
      </div>
      <Problem error={sending.error} />
      {sending.data && (
        <div role="status" className="text-sm">
          <p>{sending.data.applied ? `Imported ${sending.data.rows} rows.` : sending.data.errors.length ? "Nothing was changed:" : `${sending.data.rows} rows are fine. Nothing is changed yet.`}</p>
          <ul>
            {sending.data.errors.map((e, i) => (
              <li key={i}>
                Line {e.line}: {e.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function AdminCatalog() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const { data, error } = useAdminProductsQuery({ q, page }, { refetchOnMountOrArgChange: true });
  const [act, acting] = useAdminActionMutation();
  return (
    <div className="space-y-4">
      <CsvImport />
      <label className="block text-sm">
        Search name or SKU{" "}
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          className="rounded border border-gray-300 p-1"
        />
      </label>
      <Problem error={error ?? acting.error} />
      {data?.products.map((p) => (
        <details key={p.number} className="rounded border border-gray-200 p-2 text-sm">
          <summary>
            {p.name} · {p.status.toLowerCase()}
          </summary>
          <button
            type="button"
            className={`${button} mt-2`}
            disabled={acting.isLoading}
            onClick={() => act({ url: `/products/${p.number}`, method: "PATCH", body: { status: p.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED" } })}
          >
            {p.status === "PUBLISHED" ? "Unpublish" : "Publish"}
          </button>
          <ul>
            {p.variants.map((v) => (
              <Variant key={v.sku} variant={v} />
            ))}
          </ul>
        </details>
      ))}
      <div className="flex gap-2">
        <button type="button" className={button} disabled={page === 1} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        <button type="button" className={button} disabled={(data?.products.length ?? 0) < 20} onClick={() => setPage(page + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}
