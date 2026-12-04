import type { Response } from "express";
import type { ZodTypeAny, z } from "zod";
import { AppError } from "../errors/error.app.js";

// Checks what came with a request, or answers 400 with the names of the wrong fields.
export function parse<T extends ZodTypeAny>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const details = result.error.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
  throw new AppError(400, "VALIDATION_ERROR", "Some values are not valid.", details);
}

// A cache anywhere between us and the shopper may keep the answer for this long.
export const publicFor = (res: Response, seconds: number): void => {
  res.setHeader("cache-control", `public, max-age=${seconds}`);
};
