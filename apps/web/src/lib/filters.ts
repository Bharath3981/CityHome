// Filters live in the address, so a filtered page can be shared, bookmarked and rendered on the server.
export type SearchParams = Record<string, string | string[] | undefined>;

export interface Filters {
  colors: string[];
  brands: string[];
  maxDollars: number | null;
  inStock: boolean;
  sort: string;
  page: number;
}

export const SORTS = [
  ["featured", "Featured"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["newest", "Newest"],
] as const;

const all = (v: string | string[] | undefined): string[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]).filter(Boolean);
const one = (v: string | string[] | undefined): string => all(v)[0] ?? "";
const positive = (v: string): number | null => (/^\d{1,6}$/.test(v) && Number(v) > 0 ? Number(v) : null);

// Whatever somebody types into the address, the result is valid.
export function readFilters(params: SearchParams): Filters {
  const sort = one(params.sort);
  return {
    colors: all(params.color).slice(0, 20),
    brands: all(params.brand).slice(0, 20),
    maxDollars: positive(one(params.max)),
    inStock: one(params.stock) === "1",
    sort: SORTS.some(([value]) => value === sort) ? sort : "featured",
    page: Math.min(positive(one(params.page)) ?? 1, 1000),
  };
}

export function apiQuery(category: string, f: Filters): URLSearchParams {
  const q = new URLSearchParams({ category, sort: f.sort, page: String(f.page), pageSize: "12" });
  f.colors.forEach((c) => q.append("color", c));
  f.brands.forEach((b) => q.append("brand", b));
  if (f.maxDollars) q.set("maxPrice", String(f.maxDollars * 100));
  if (f.inStock) q.set("inStock", "true");
  return q;
}

export function pageHref(path: string, f: Filters, page: number): string {
  const q = new URLSearchParams();
  f.colors.forEach((c) => q.append("color", c));
  f.brands.forEach((b) => q.append("brand", b));
  if (f.maxDollars) q.set("max", String(f.maxDollars));
  if (f.inStock) q.set("stock", "1");
  if (f.sort !== "featured") q.set("sort", f.sort);
  if (page > 1) q.set("page", String(page));
  const text = q.toString();
  return text ? `${path}?${text}` : path;
}
