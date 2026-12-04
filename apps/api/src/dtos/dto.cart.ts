import { z } from "zod";
import type { ImageDto } from "./dto.catalog.js";

export const MAX_PER_LINE = 10;
export const MAX_LINES = 30;

const sku = z.string().regex(/^[A-Za-z0-9-]{1,40}$/);
const quantity = z.number().int().min(1).max(MAX_PER_LINE);

export const addItemBody = z.object({ sku, quantity: quantity.default(1) }).strict(); // a price sent by the browser is refused
export const setQuantityBody = z.object({ quantity }).strict();
export const skuParams = z.object({ sku });

export interface CartLineDto {
  sku: string;
  quantity: number;
  name: string;
  color: string;
  productNumber: number;
  slug: string;
  image: ImageDto | null;
  unitPriceMinor: number;
  lineTotalMinor: number;
  available: boolean; // enough stock for this quantity right now; checked again at checkout
}

export interface CartDto {
  lines: CartLineDto[];
  count: number; // number of items, for the badge
  subtotalMinor: number;
  currency: string;
}
