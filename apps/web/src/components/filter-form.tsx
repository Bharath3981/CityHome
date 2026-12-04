import Link from "next/link";
import { SORTS, type Filters } from "@/lib/filters";

// A plain GET form: it works before JavaScript loads, and the address always shows what is filtered.
// A new filter starts again at page 1, because "page" is not part of the form.
export function FilterForm({ path, filters, facets }: Readonly<{ path: string; filters: Filters; facets: { colors: string[]; brands: string[] } }>) {
  const group = (legend: string, name: string, values: string[], selected: string[]) => (
    <fieldset className="space-y-1">
      <legend className="font-medium">{legend}</legend>
      {values.map((v) => (
        <label key={v} className="flex items-center gap-2">
          <input type="checkbox" name={name} value={v} defaultChecked={selected.includes(v)} />
          {v}
        </label>
      ))}
    </fieldset>
  );

  return (
    // the key makes the boxes follow the address when it changes
    <form action={path} method="get" aria-label="Filters" className="space-y-4 text-sm" key={JSON.stringify(filters)}>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="stock" value="1" defaultChecked={filters.inStock} />
        In stock only
      </label>
      <label className="block">
        <span className="font-medium">Sort by</span>
        <select name="sort" defaultValue={filters.sort} className="mt-1 block w-full rounded border border-gray-300 p-1">
          {SORTS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="font-medium">Highest price ($)</span>
        <input type="number" name="max" min={1} defaultValue={filters.maxDollars ?? ""} className="mt-1 block w-full rounded border border-gray-300 p-1" />
      </label>
      {group("Color", "color", facets.colors, filters.colors)}
      {group("Brand", "brand", facets.brands, filters.brands)}
      <div className="flex items-center gap-3">
        <button type="submit" className="rounded bg-gray-900 px-4 py-2 text-white">
          Apply
        </button>
        <Link href={path} className="underline">
          Clear
        </Link>
      </div>
    </form>
  );
}
