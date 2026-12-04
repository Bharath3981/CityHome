// The rules of the catalog. A service knows nothing about HTTP.
import type { AvailabilityDto, CategoryDto, ProductDetailDto, ProductListDto, ProductListQuery } from "../dtos/dto.catalog.js";
import { NotFoundError } from "../errors/error.app.js";
import { toCategoryTree, toProductCard, toProductDetail } from "../mappers/mapper.catalog.js";
import * as catalogRepo from "../repos/repo.catalog.js";

const LOW_STOCK = 3;

export async function getCategories(): Promise<CategoryDto[]> {
  return toCategoryTree(await catalogRepo.listCategories());
}

export async function listProducts(query: ProductListQuery): Promise<ProductListDto> {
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

export async function getProduct(number: number): Promise<ProductDetailDto> {
  return toProductDetail(await findOrFail(number));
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
