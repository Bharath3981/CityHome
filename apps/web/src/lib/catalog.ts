// How the server asks the API for catalog data. The answers are cached by Next.js for REVALIDATE seconds, so a busy
// page does not ask the API every time. Stock is NOT read here: it must never be cached.
import "server-only";
import type { Category, Product, ProductList } from "./types";

const API_URL = process.env.API_URL ?? "http://localhost:5200";
const REVALIDATE = 60;

export class ApiUnavailableError extends Error {}

async function getJson<T>(path: string): Promise<T | null> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/v1${path}`, { next: { revalidate: REVALIDATE }, signal: AbortSignal.timeout(5000) });
  } catch {
    throw new ApiUnavailableError("The catalog service did not answer.");
  }
  if (res.status === 404 || res.status === 400) return null; // no such thing
  if (!res.ok) throw new ApiUnavailableError(`The catalog service answered ${res.status}.`);
  return (await res.json()) as T;
}

// The navigation must never break a page: without an answer it is simply empty.
export async function getCategories(): Promise<Category[]> {
  try {
    return (await getJson<{ categories: Category[] }>("/categories"))?.categories ?? [];
  } catch {
    return [];
  }
}

export const getProducts = (query: URLSearchParams) => getJson<ProductList>(`/products?${query.toString()}`);

export const getProduct = (number: number) => getJson<Product>(`/products/${number}`);

export function findCategory(tree: Category[], path: string[]): Category[] | null {
  const trail: Category[] = [];
  let level = tree;
  for (const slug of path) {
    const found = level.find((c) => c.slug === slug);
    if (!found) return null;
    trail.push(found);
    level = found.children;
  }
  return trail;
}
