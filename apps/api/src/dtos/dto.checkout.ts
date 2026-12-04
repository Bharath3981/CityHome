import { z } from "zod";

const postalCode = z.string().regex(/^\d{5}$/, "A ZIP code has 5 digits.");
const text = (max: number) => z.string().trim().min(1).max(max);

export const estimateQuery = z.object({ postalCode, sku: z.string().regex(/^[A-Za-z0-9-]{1,40}$/), quantity: z.coerce.number().int().min(1).max(10).default(1) });
export const storesQuery = z.object({ sku: z.string().regex(/^[A-Za-z0-9-]{1,40}$/) });

const address = z
  .object({
    name: text(100),
    line1: text(200),
    line2: z.string().trim().max(200).optional(),
    city: text(100),
    state: z.string().trim().regex(/^[A-Za-z]{2}$/, "Two letters, such as FL.").toUpperCase(),
    postalCode,
    phone: z.string().trim().regex(/^[0-9+() .-]{7,20}$/, "A phone number."),
  })
  .strict();

export const quoteBody = z.discriminatedUnion("fulfilment", [
  z.object({ fulfilment: z.literal("DELIVERY"), postalCode }).strict(),
  z.object({ fulfilment: z.literal("PICKUP"), storeId: z.string().uuid() }).strict(),
]);

// expectedTotalMinor is the total the shopper saw. It is only compared: the amounts are always calculated here.
const common = { email: z.string().trim().toLowerCase().email().max(200).optional(), expectedTotalMinor: z.number().int().min(0) };
export const checkoutBody = z.discriminatedUnion("fulfilment", [
  z.object({ fulfilment: z.literal("DELIVERY"), address, ...common }).strict(),
  z.object({ fulfilment: z.literal("PICKUP"), storeId: z.string().uuid(), ...common }).strict(),
]);

export const idempotencyKey = z.string({ required_error: "The Idempotency-Key header is needed." }).regex(/^[A-Za-z0-9-]{16,80}$/);
export const orderParams = z.object({ number: z.coerce.number().int().positive().max(2_000_000_000) });

export type QuoteBody = z.infer<typeof quoteBody>;
export type CheckoutBody = z.infer<typeof checkoutBody>;

export interface QuoteDto {
  lines: { sku: string; name: string; color: string; quantity: number; unitPriceMinor: number; lineTotalMinor: number }[];
  subtotalMinor: number;
  deliveryMinor: number;
  taxMinor: number;
  totalMinor: number;
  currency: string;
  date: string; // YYYY-MM-DD: delivery day, or the day it is ready for pickup
}

export interface OrderDto extends Omit<QuoteDto, "lines"> {
  number: number;
  status: string;
  fulfilment: "DELIVERY" | "PICKUP";
  email: string;
  heldUntil: string | null; // unpaid: the stock is kept for you until then
  lines: { sku: string; name: string; quantity: number; unitPriceMinor: number; lineTotalMinor: number; returnable: number }[];
  returns: { sku: string; quantity: number; status: string }[];
}
