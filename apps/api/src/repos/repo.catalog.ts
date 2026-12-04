import { Prisma } from "@prisma/client";
import type { ProductSort } from "../dtos/dto.catalog.js";
import { db } from "./repo.client.js";

export const listCategories = () =>
  db.category.findMany({ orderBy: { position: "asc" }, select: { id: true, parent_id: true, slug: true, name: true } });

export interface ProductFilter {
  category?: string;
  colors: string[];
  brands: string[];
  maxPrice?: number;
  inStock: boolean;
  dealsOnly: boolean;
  sort: ProductSort;
  page: number;
  pageSize: number;
}

export interface ProductRow {
  number: bigint;
  name: string;
  slug: string;
  brand: string | null;
  price_minor: bigint;
  compare_at_minor: bigint | null;
  in_stock: boolean;
  colors: { name: string; hex: string | null }[];
  image_key: string | null;
  image_alt: string | null;
  total: bigint;
}

// A category and everything under it.
const scope = (category?: string) =>
  category
    ? Prisma.sql`p.category_id IN (
        WITH RECURSIVE tree AS (
          SELECT id FROM category WHERE slug = ${category}
          UNION ALL SELECT c.id FROM category c JOIN tree t ON c.parent_id = t.id
        ) SELECT id FROM tree)`
    : Prisma.sql`TRUE`;

// Stock that can still be sold, per variant.
const AVAILABLE = Prisma.sql`COALESCE((SELECT SUM(i.on_hand - i.reserved) FROM inventory i WHERE i.variant_id = v.id), 0)`;

const ORDER: Record<ProductSort, Prisma.Sql> = {
  featured: Prisma.sql`(compare_at_minor IS NULL), number`,
  price_asc: Prisma.sql`price_minor ASC, number`,
  price_desc: Prisma.sql`price_minor DESC, number`,
  newest: Prisma.sql`number DESC`,
};

// A product is listed when at least ONE of its variants passes every variant filter at the same time
// (so "navy, under $800, in stock" does not match a product whose navy one is sold out).
export function findProducts(f: ProductFilter): Promise<ProductRow[]> {
  const where = [Prisma.sql`p.status = 'PUBLISHED'`, Prisma.sql`v.active`, scope(f.category)];
  if (f.colors.length) where.push(Prisma.sql`v.color_name IN (${Prisma.join(f.colors)})`);
  if (f.brands.length) where.push(Prisma.sql`b.name IN (${Prisma.join(f.brands)})`);
  if (f.maxPrice !== undefined) where.push(Prisma.sql`v.price_minor <= ${f.maxPrice}`);
  if (f.inStock) where.push(Prisma.sql`${AVAILABLE} > 0`);
  if (f.dealsOnly) where.push(Prisma.sql`v.compare_at_minor > v.price_minor`);

  return db.$queryRaw<ProductRow[]>`
    WITH matches AS (
      SELECT p.id, p.number, p.name, p.slug, b.name AS brand,
             MIN(v.price_minor) AS price_minor,
             MIN(v.compare_at_minor) AS compare_at_minor,
             BOOL_OR(${AVAILABLE} > 0) AS in_stock
        FROM product p
        JOIN variant v ON v.product_id = p.id
        LEFT JOIN brand b ON b.id = p.brand_id
       WHERE ${Prisma.join(where, " AND ")}
       GROUP BY p.id, b.name
    )
    SELECT m.number, m.name, m.slug, m.brand, m.price_minor, m.compare_at_minor, m.in_stock,
           (SELECT json_agg(json_build_object('name', c.color_name, 'hex', c.color_hex) ORDER BY c.sku)
              FROM variant c WHERE c.product_id = m.id AND c.active) AS colors,
           img.s3_key AS image_key, img.alt_text AS image_alt,
           COUNT(*) OVER () AS total
      FROM matches m
      LEFT JOIN LATERAL (
        SELECT s3_key, alt_text FROM product_media WHERE product_id = m.id AND kind = 'IMAGE' ORDER BY position LIMIT 1
      ) img ON TRUE
     ORDER BY ${ORDER[f.sort]}
     LIMIT ${f.pageSize} OFFSET ${(f.page - 1) * f.pageSize}`;
}

// What can be filtered by inside a category, whatever is selected now.
export async function findFacets(category?: string) {
  const from = Prisma.sql`FROM product p JOIN variant v ON v.product_id = p.id LEFT JOIN brand b ON b.id = p.brand_id
                          WHERE p.status = 'PUBLISHED' AND v.active AND ${scope(category)}`;
  const [colors, brands] = await Promise.all([
    db.$queryRaw<{ value: string }[]>`SELECT DISTINCT v.color_name AS value ${from} ORDER BY value`,
    db.$queryRaw<{ value: string }[]>`SELECT DISTINCT b.name AS value ${from} AND b.name IS NOT NULL ORDER BY value`,
  ]);
  return { colors: colors.map((c) => c.value), brands: brands.map((b) => b.value) };
}

export const findProductByNumber = (number: number) =>
  db.product.findFirst({
    where: { number, status: "PUBLISHED" },
    include: {
      brand: true,
      collection: true,
      category: { include: { category: true } }, // the category and its parent, for the breadcrumbs
      variant: { where: { active: true }, orderBy: { sku: "asc" }, include: { inventory: true } },
      product_media: { orderBy: { position: "asc" } },
    },
  });

export type ProductDetailRow = NonNullable<Awaited<ReturnType<typeof findProductByNumber>>>;

// The current facts of some variants, for the cart: it stores only SKU and quantity.
export const findVariantsBySku = (skus: string[]) =>
  db.variant.findMany({
    where: { sku: { in: skus }, active: true, product: { status: "PUBLISHED" } },
    include: { product: true, inventory: true, product_media: { orderBy: { position: "asc" }, take: 1 } },
  });
