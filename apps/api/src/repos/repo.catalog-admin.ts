// Changes to the catalog by staff.
import type { Prisma } from "@prisma/client";
import { db } from "./repo.client.js";

type Tx = Prisma.TransactionClient;

export const listProducts = (q: string | undefined, page: number, pageSize: number) =>
  db.product.findMany({
    where: q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { variant: { some: { sku: { contains: q, mode: "insensitive" } } } }] } : {},
    orderBy: { number: "asc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: { variant: { orderBy: { sku: "asc" }, include: { inventory: { include: { location: true } } } } },
  });
export const findProduct = (number: number) => db.product.findUnique({ where: { number } });
export const findVariant = (sku: string) => db.variant.findUnique({ where: { sku } });
export const findVariants = (tx: Tx, skus: string[]) => tx.variant.findMany({ where: { sku: { in: skus } }, include: { inventory: true } });
export const findWarehouse = () => db.location.findFirst({ where: { kind: "WAREHOUSE" }, orderBy: { name: "asc" } });
export const findLocation = (id: string) => db.location.findUnique({ where: { id } });

export const updateProduct = (tx: Tx, number: number, data: Prisma.productUpdateInput) => tx.product.update({ where: { number }, data: { ...data, updated_at: new Date() } });
export const updateVariant = (tx: Tx, id: string, data: Prisma.variantUpdateInput) => tx.variant.update({ where: { id }, data });

// false: fewer pieces than are already promised to buyers. One statement, so a checkout cannot slip in between.
export async function setStock(tx: Tx, locationId: string, variantId: string, onHand: number): Promise<boolean> {
  const rows = await tx.$executeRaw`INSERT INTO inventory (location_id, variant_id, on_hand) VALUES (${locationId}::uuid, ${variantId}::uuid, ${onHand})
    ON CONFLICT (location_id, variant_id) DO UPDATE SET on_hand = EXCLUDED.on_hand WHERE inventory.reserved <= EXCLUDED.on_hand`;
  return rows === 1;
}
