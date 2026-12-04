// Sending email. On a laptop every email becomes a file you can read; Amazon SES replaces this in Phase 10.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { env } from "../config/env.js";

export interface Mail {
  to: string;
  subject: string;
  text: string;
}
export type Mailer = (mail: Mail) => Promise<void>;

export const fileMailer: Mailer = async ({ to, subject, text }) => {
  if (env.NODE_ENV === "production") throw new Error("No real mailer is set up for production yet.");
  await mkdir(env.MAIL_DIR, { recursive: true });
  const file = join(env.MAIL_DIR, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.txt`);
  await writeFile(file, `To: ${to}\nSubject: ${subject}\n\n${text}\n`);
};
