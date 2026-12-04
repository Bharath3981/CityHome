// Staff changes to the catalog. After every change the catalog cache is cleared.
import type { ProductPatch, VariantPatch } from "../dtos/dto.admin.js";
import { AppError, NotFoundError } from "../errors/error.app.js";
import * as adminRepo from "../repos/repo.admin.js";
import * as repo from "../repos/repo.catalog-admin.js";
import { invalidateCatalog } from "./service.cache.js";

const PAGE = 20;
const MAX_ROWS = 1000;

async function changed(): Promise<void> {
  await invalidateCatalog().catch(() => false); // the change is saved; an old entry expires by itself
}

export async function list(q: string | undefined, page: number) {
  return {
    products: (await repo.listProducts(q, page, PAGE)).map((p) => ({
      number: Number(p.number),
      name: p.name,
      description: p.description,
      status: p.status,
      variants: p.variant.map((v) => ({
        sku: v.sku,
        color: v.color_name,
        priceMinor: Number(v.price_minor),
        compareAtMinor: v.compare_at_minor === null ? null : Number(v.compare_at_minor),
        active: v.active,
        stock: v.inventory.map((i) => ({ locationId: i.location_id, location: i.location.name, onHand: i.on_hand, reserved: i.reserved })),
      })),
    })),
    page,
  };
}

export async function updateProduct(number: number, patch: ProductPatch, staffId: string): Promise<void> {
  if (!(await repo.findProduct(number))) throw new NotFoundError("No such product.");
  await adminRepo.transaction(async (tx) => {
    await repo.updateProduct(tx, number, patch);
    await adminRepo.audit(tx, staffId, "product.update", "product", String(number), patch);
  });
  await changed();
}

const badPrice = () => new AppError(400, "VALIDATION_ERROR", "The struck-through price cannot be lower than the price.");

export async function updateVariant(sku: string, patch: VariantPatch, staffId: string): Promise<void> {
  const variant = await repo.findVariant(sku);
  if (!variant) throw new NotFoundError("No such SKU.");
  const price = patch.priceMinor ?? Number(variant.price_minor);
  const compare = patch.compareAtMinor === undefined ? variant.compare_at_minor && Number(variant.compare_at_minor) : patch.compareAtMinor;
  if (compare !== null && compare < price) throw badPrice();
  await adminRepo.transaction(async (tx) => {
    await repo.updateVariant(tx, variant.id, { price_minor: patch.priceMinor, compare_at_minor: patch.compareAtMinor, active: patch.active });
    await adminRepo.audit(tx, staffId, "variant.update", "variant", sku, patch);
  });
  await changed();
}

export async function setStock(sku: string, locationId: string, onHand: number, staffId: string): Promise<void> {
  const variant = await repo.findVariant(sku);
  if (!variant || !(await repo.findLocation(locationId))) throw new NotFoundError("No such SKU or location.");
  await adminRepo.transaction(async (tx) => {
    if (!(await repo.setStock(tx, locationId, variant.id, onHand))) throw new AppError(409, "BELOW_RESERVED", "More pieces than that are already held for buyers.");
    await adminRepo.audit(tx, staffId, "stock.set", "variant", sku, { locationId, onHand });
  });
  await changed();
}

export interface ImportResult {
  rows: number;
  applied: boolean;
  errors: { line: number; message: string }[];
}

// CSV with the header sku,price_minor,compare_at_minor,on_hand. An empty cell leaves that value as it is.
// All or nothing: one wrong line and nothing changes. Stock goes to the warehouse.
export async function importCsv(csv: string, dryRun: boolean, staffId: string): Promise<ImportResult> {
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/);
  while (lines.length && !lines[lines.length - 1]!.trim()) lines.pop();
  const [header, ...body] = lines;
  if (header?.trim() !== "sku,price_minor,compare_at_minor,on_hand") throw new AppError(400, "VALIDATION_ERROR", "The first line must be: sku,price_minor,compare_at_minor,on_hand");
  if (body.length === 0 || body.length > MAX_ROWS) throw new AppError(400, "VALIDATION_ERROR", `Give 1 to ${MAX_ROWS} rows.`);
  const warehouse = (await repo.findWarehouse())!;

  const errors: ImportResult["errors"] = [];
  const seen = new Set<string>();
  const rows = body.map((text, index) => {
    const line = index + 2;
    const cells = text.split(",").map((c) => c.trim());
    const [sku = "", ...numbers] = cells;
    if (cells.length !== 4 || !sku || numbers.some((n) => !/^\d{0,8}$/.test(n))) errors.push({ line, message: "Needs a SKU and three whole numbers or empty cells." });
    else if (seen.has(sku)) errors.push({ line, message: `${sku} appears twice.` });
    seen.add(sku);
    const [price, compare, onHand] = numbers.map((n) => (n ? Number(n) : undefined));
    return { line, sku, price, compare, onHand };
  });

  const result = (applied: boolean): ImportResult => ({ rows: rows.length, applied, errors: errors.slice(0, 50) });
  const dry = new Error("dry run");
  try {
    await adminRepo.transaction(async (tx) => {
      const known = new Map((await repo.findVariants(tx, [...seen])).map((v) => [v.sku, v]));
      for (const row of rows) {
        const variant = known.get(row.sku);
        if (!variant) {
          errors.push({ line: row.line, message: `There is no SKU ${row.sku}.` });
          continue;
        }
        const price = row.price ?? Number(variant.price_minor);
        const compare = row.compare ?? (variant.compare_at_minor === null ? null : Number(variant.compare_at_minor));
        if (compare !== null && compare < price) errors.push({ line: row.line, message: "The struck-through price would be lower than the price." });
        const reserved = variant.inventory.find((i) => i.location_id === warehouse.id)?.reserved ?? 0;
        if (row.onHand !== undefined && row.onHand < reserved) errors.push({ line: row.line, message: `${reserved} are held for buyers.` });
      }
      if (errors.length || dryRun) throw dry;
      for (const row of rows) {
        const variant = known.get(row.sku)!;
        await repo.updateVariant(tx, variant.id, { price_minor: row.price, compare_at_minor: row.compare });
        if (row.onHand !== undefined && !(await repo.setStock(tx, warehouse.id, variant.id, row.onHand))) {
          errors.push({ line: row.line, message: "Stock was taken by a buyer while importing. Try again." });
          throw dry;
        }
      }
      await adminRepo.audit(tx, staffId, "catalog.import", "catalog", "csv", { rows: rows.length });
    });
  } catch (error) {
    if (error !== dry) throw error;
    return result(false);
  }
  await changed();
  return result(true);
}
