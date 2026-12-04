import { z } from "zod";

export const reviewBody = z.object({ rating: z.number().int().min(1).max(5), body: z.string().trim().min(10, "At least 10 letters.").max(2000) }).strict();
export const returnBody = z.object({ sku: z.string().regex(/^[A-Za-z0-9-]{1,40}$/), quantity: z.number().int().min(1).max(100), reason: z.string().trim().min(3).max(500) }).strict();
export type ReviewBody = z.infer<typeof reviewBody>;
export type ReturnBody = z.infer<typeof returnBody>;
