import { z } from "zod";

const email = z.string().trim().toLowerCase().email().max(254);

export const registerBody = z.object({
  name: z.string().trim().min(1).max(100),
  email,
  // bcrypt only reads the first 72 bytes, so longer is refused instead of silently cut
  password: z.string().min(8).refine((p) => Buffer.byteLength(p) <= 72, "is too long"),
});
export type RegisterBody = z.infer<typeof registerBody>;

export const loginBody = z.object({ email, password: z.string().min(1).max(200) });
export type LoginBody = z.infer<typeof loginBody>;

export interface UserDto {
  id: string;
  name: string;
  email: string;
  role: string;
}
