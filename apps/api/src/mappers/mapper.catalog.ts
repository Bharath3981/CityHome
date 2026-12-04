// Database rows to what we send. Table rows never leave the API as they are.
import type { CategoryDto, ImageDto, ProductCardDto, ProductDetailDto } from "../dtos/dto.catalog.js";
import type { ProductDetailRow, ProductRow } from "../repos/repo.catalog.js";

const image = (key: string | null | undefined, alt: string | null | undefined): ImageDto | null =>
  key ? { src: `/${key}`, alt: alt ?? "" } : null;

export function toCategoryTree(rows: { id: string; parent_id: string | null; slug: string; name: string }[]): CategoryDto[] {
  const nodes = new Map<string, CategoryDto>(rows.map((r) => [r.id, { slug: r.slug, name: r.name, children: [] }]));
  const roots: CategoryDto[] = [];
  for (const row of rows) {
    const parent = row.parent_id ? nodes.get(row.parent_id) : undefined;
    (parent ? parent.children : roots).push(nodes.get(row.id)!);
  }
  return roots;
}

export const toProductCard = (row: ProductRow): ProductCardDto => ({
  number: Number(row.number),
  name: row.name,
  slug: row.slug,
  brand: row.brand,
  priceMinor: Number(row.price_minor),
  compareAtMinor: row.compare_at_minor === null ? null : Number(row.compare_at_minor),
  currency: "USD",
  inStock: row.in_stock,
  colors: row.colors,
  image: image(row.image_key, row.image_alt),
});

export function toProductDetail(row: ProductDetailRow): ProductDetailDto {
  const { category } = row;
  const breadcrumbs = [category.category, category].filter((c) => c !== null).map((c) => ({ slug: c.slug, name: c.name }));
  return {
    number: Number(row.number),
    name: row.name,
    slug: row.slug,
    description: row.description,
    brand: row.brand?.name ?? null,
    collection: row.collection?.name ?? null,
    breadcrumbs,
    specs: row.specs as Record<string, string>,
    variants: row.variant.map((v) => {
      const media = row.product_media.find((m) => m.variant_id === v.id) ?? row.product_media[0];
      return {
        sku: v.sku,
        color: v.color_name,
        colorHex: v.color_hex,
        priceMinor: Number(v.price_minor),
        compareAtMinor: v.compare_at_minor === null ? null : Number(v.compare_at_minor),
        currency: v.currency,
        size: v.width_in && v.height_in && v.depth_in ? { widthIn: Number(v.width_in), heightIn: Number(v.height_in), depthIn: Number(v.depth_in) } : null,
        image: image(media?.s3_key, media?.alt_text),
      };
    }),
  };
}
