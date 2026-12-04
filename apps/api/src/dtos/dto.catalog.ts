// What the catalog endpoints accept and send. Query strings are checked with Zod before a service sees them.
import { z } from "zod";

export const productSorts = ["featured", "price_asc", "price_desc", "newest"] as const;
export type ProductSort = (typeof productSorts)[number];

// ?color=Navy and ?color=Navy&color=Sage both become a list
const list = z
  .union([z.string().max(60), z.array(z.string().max(60)).max(20)])
  .optional()
  .transform((v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]));

export const productListQuery = z.object({
  category: z.string().regex(/^[a-z0-9-]{1,60}$/).optional(),
  color: list,
  brand: list,
  maxPrice: z.coerce.number().int().min(0).max(100_000_000).optional(), // cents
  inStock: z.enum(["true", "false"]).optional().transform((v) => v === "true"),
  deals: z.enum(["true", "false"]).optional().transform((v) => v === "true"),
  sort: z.enum(productSorts).default("featured"),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(12),
});
export type ProductListQuery = z.infer<typeof productListQuery>;

export const productNumberParams = z.object({ number: z.coerce.number().int().min(1).max(2_000_000_000) });

export interface CategoryDto {
  slug: string;
  name: string;
  children: CategoryDto[];
}

export interface ImageDto {
  src: string; // path of the image, relative to the web app
  alt: string;
}

export interface ProductCardDto {
  number: number;
  name: string;
  slug: string;
  brand: string | null;
  priceMinor: number;
  compareAtMinor: number | null;
  currency: string;
  inStock: boolean;
  colors: { name: string; hex: string | null }[];
  image: ImageDto | null;
}

export interface ProductListDto {
  items: ProductCardDto[];
  total: number;
  page: number;
  pageSize: number;
  facets: { colors: string[]; brands: string[] };
}

export interface VariantDto {
  sku: string;
  color: string;
  colorHex: string | null;
  priceMinor: number;
  compareAtMinor: number | null;
  currency: string;
  size: { widthIn: number; heightIn: number; depthIn: number } | null;
  image: ImageDto | null;
}

export interface ProductDetailDto {
  number: number;
  name: string;
  slug: string;
  description: string;
  brand: string | null;
  collection: string | null;
  breadcrumbs: { slug: string; name: string }[];
  specs: Record<string, string>;
  variants: VariantDto[];
}

// Asked separately and never cached: stock changes, product text hardly does.
export interface AvailabilityDto {
  variants: { sku: string; available: boolean; lowStock: boolean }[];
}
