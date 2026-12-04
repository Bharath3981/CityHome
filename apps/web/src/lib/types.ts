// The shapes the API sends. The web app is deployed separately, so it keeps its own copy.
export interface Category {
  slug: string;
  name: string;
  children: Category[];
}

export interface Image {
  src: string;
  alt: string;
}

export interface Money {
  priceMinor: number;
  compareAtMinor: number | null;
  currency: string;
}

export interface ProductCardData extends Money {
  number: number;
  name: string;
  slug: string;
  brand: string | null;
  inStock: boolean;
  colors: { name: string; hex: string | null }[];
  image: Image | null;
}

export interface ProductList {
  items: ProductCardData[];
  total: number;
  page: number;
  pageSize: number;
  facets: { colors: string[]; brands: string[] };
}

export interface Variant extends Money {
  sku: string;
  color: string;
  colorHex: string | null;
  size: { widthIn: number; heightIn: number; depthIn: number } | null;
  image: Image | null;
}

export interface Product {
  number: number;
  name: string;
  slug: string;
  description: string;
  brand: string | null;
  collection: string | null;
  breadcrumbs: { slug: string; name: string }[];
  specs: Record<string, string>;
  variants: Variant[];
}

export interface Availability {
  variants: { sku: string; available: boolean; lowStock: boolean }[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface CartLine {
  sku: string;
  quantity: number;
  name: string;
  color: string;
  productNumber: number;
  slug: string;
  image: Image | null;
  unitPriceMinor: number;
  lineTotalMinor: number;
  available: boolean;
}

export interface Cart {
  lines: CartLine[];
  count: number;
  subtotalMinor: number;
  currency: string;
}

export type Estimate = { deliverable: true; date: string; feeMinor: number } | { deliverable: false; reason: string };

export interface Store {
  id: string;
  name: string;
  postalCode: string;
}

export interface StoreStock extends Store {
  available: boolean;
  readyDate: string;
}

export interface Quote {
  lines: { sku: string; name: string; color?: string; quantity: number; unitPriceMinor: number; lineTotalMinor: number }[];
  subtotalMinor: number;
  deliveryMinor: number;
  taxMinor: number;
  totalMinor: number;
  currency: string;
  date: string;
}

export interface Wish {
  sku: string;
  color: string;
  name: string;
  productNumber: number;
  slug: string;
  priceMinor: number;
  currency: string;
}

export interface Reviews {
  average: number | null;
  count: number;
  reviews: { id: string; rating: number; body: string; author: string; at: string }[];
}

export interface Order extends Omit<Quote, "lines"> {
  lines: (Quote["lines"][number] & { returnable: number })[];
  returns: { sku: string; quantity: number; status: string }[];
  number: number;
  status: string;
  fulfilment: "DELIVERY" | "PICKUP";
  email: string;
  heldUntil: string | null;
}

export type Destination = { fulfilment: "DELIVERY"; postalCode: string } | { fulfilment: "PICKUP"; storeId: string };

export interface Address {
  name: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  phone: string;
}

export type CheckoutRequest = { email?: string; expectedTotalMinor: number } & ({ fulfilment: "DELIVERY"; address: Address } | { fulfilment: "PICKUP"; storeId: string });
