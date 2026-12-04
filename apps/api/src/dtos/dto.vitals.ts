import { z } from "zod";

export const vitalBody = z
  .object({
    name: z.enum(["LCP", "CLS", "INP", "FCP", "TTFB"]),
    value: z.number().finite().min(0).max(3_600_000),
    rating: z.enum(["good", "needs-improvement", "poor"]).optional(),
    path: z.string().max(200).regex(/^\/[^?#]*$/),
  })
  .strict();
