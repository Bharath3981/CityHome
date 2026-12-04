// The rules of the catalog. A service knows nothing about HTTP.
import { createHash } from "node:crypto";
import type { AvailabilityDto, CategoryDto, ProductDetailDto, ProductListDto, ProductListQuery } from "../dtos/dto.catalog.js";
import { NotFoundError } from "../errors/error.app.js";
import { toCategoryTree, toProductCard, toProductDetail } from "../mappers/mapper.catalog.js";
import * as catalogRepo from "../repos/repo.catalog.js";
import { cached } from "./service.cache.js";

const LOW_STOCK = 3;
// Seconds an answer may be old. Availability, cart and checkout prices are never cached.
const TTL = { categories: 300, list: 60, product: 60 };

export function getCategories(): Promise<CategoryDto[]> {
  return cached("categories", TTL.categories, async () => toCategoryTree(await catalogRepo.listCategories()));
}

export function listProducts(query: ProductListQuery): Promise<ProductListDto> {
  // the same question in another order must find the same answer
  const key = JSON.stringify({ ...query, color: [...query.color].sort(), brand: [...query.brand].sort() });
  return cached(`list:${createHash("sha256").update(key).digest("base64url")}`, TTL.list, () => loadList(query));
}

async function loadList(query: ProductListQuery): Promise<ProductListDto> {
  const { category, color, brand, maxPrice, inStock, deals, sort, page, pageSize } = query;
  if (category) {
    const exists = (await catalogRepo.listCategories()).some((c) => c.slug === category);
    if (!exists) throw new NotFoundError("No such category.");
  }
  const [rows, facets] = await Promise.all([
    catalogRepo.findProducts({ category, colors: color, brands: brand, maxPrice, inStock, dealsOnly: deals, sort, page, pageSize }),
    catalogRepo.findFacets(category),
  ]);
  return { items: rows.map(toProductCard), total: rows[0] ? Number(rows[0].total) : 0, page, pageSize, facets };
}

const findOrFail = async (number: number) => {
  const row = await catalogRepo.findProductByNumber(number);
  if (!row) throw new NotFoundError("No such product.");
  return row;
};

export function getProduct(number: number): Promise<ProductDetailDto> {
  return cached(`product:${number}`, TTL.product, async () => toProductDetail(await findOrFail(number)));
}

export async function getAvailability(number: number): Promise<AvailabilityDto> {
  const row = await findOrFail(number);
  return {
    variants: row.variant.map((v) => {
      const left = v.inventory.reduce((sum, i) => sum + i.on_hand - i.reserved, 0);
      return { sku: v.sku, available: left > 0, lowStock: left > 0 && left <= LOW_STOCK }; // the exact number is not told
    }),
  };
}
