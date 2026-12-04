import { z } from "zod";

const sku = z.string().regex(/^[A-Za-z0-9-]{1,40}$/);
const money = z.number().int().min(0).max(100_000_000);

export const idParams = z.object({ id: z.string().uuid() });
export const skuParams = z.object({ sku });
export const orderListQuery = z.object({
  status: z.enum(["PENDING_PAYMENT", "PAYMENT_FAILED", "CONFIRMED", "PREPARING", "PARTIALLY_SHIPPED", "SHIPPED", "DELIVERED", "CANCELLED"]).optional(),
  before: z.coerce.number().int().positive().optional(),
});
export const shipmentBody = z
  .object({ items: z.array(z.object({ sku, quantity: z.number().int().min(1).max(100) }).strict()).min(1).max(50) })
  .strict()
  .refine((b) => new Set(b.items.map((i) => i.sku)).size === b.items.length, "Each SKU once.");
export const returnListQuery = z.object({ status: z.enum(["REQUESTED", "APPROVED", "REJECTED", "RECEIVED", "REFUNDED"]).optional() });
export const receiveBody = z.object({ restock: z.boolean() }).strict(); // damaged goods do not go back on sale

export const catalogListQuery = z.object({ q: z.string().trim().max(60).optional(), page: z.coerce.number().int().min(1).max(1000).default(1) });
const something = (v: object) => Object.keys(v).length > 0;
export const productPatch = z
  .object({ name: z.string().trim().min(1).max(200), description: z.string().trim().max(5000), status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]) })
  .partial()
  .strict()
  .refine(something, "Nothing to change.");
export const variantPatch = z.object({ priceMinor: money, compareAtMinor: money.nullable(), active: z.boolean() }).partial().strict().refine(something, "Nothing to change.");
export const stockBody = z.object({ locationId: z.string().uuid(), onHand: z.number().int().min(0).max(100_000) }).strict();
export const importQuery = z.object({ dryRun: z.enum(["true", "false"]).default("true").transform((v) => v === "true") });

export type ProductPatch = z.infer<typeof productPatch>;
export type VariantPatch = z.infer<typeof variantPatch>;
