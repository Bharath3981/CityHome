// The settings of the API, checked once at start-up. A wrong value stops the server with a clear message.
import { z } from "zod";

// Conveniences for a laptop (docker-compose.yml). Production must give its own values.
const LOCAL = {
  DATABASE_URL: "postgresql://cityhome:cityhome_local_dev@localhost:5434/cityhome",
  JWT_SECRET: "local-development-secret-not-for-production",
  DYNAMODB_ENDPOINT: "http://localhost:8100",
  SQS_ENDPOINT: "http://localhost:9324",
  WEB_ORIGIN: "http://localhost:3200",
  REDIS_URL: "redis://localhost:6380",
};

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(5200),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, "must be a postgresql:// address").optional(),
    JWT_SECRET: z.string().min(32, "must be at least 32 characters").optional(),
    WEB_ORIGIN: z.string().url().optional(), // the only site allowed to send changing requests
    // Redis: catalog cache and rate limits. The shop works without it, only slower and unprotected.
    REDIS_URL: z.string().regex(/^rediss?:\/\//, "must be a redis:// address").optional(),
    // How many proxies in front of the API add the shopper's address to X-Forwarded-For. 0: believe nobody.
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
    AWS_REGION: z.string().default("us-east-1"),
    DYNAMODB_ENDPOINT: z.string().url().optional(), // leave empty on AWS
    CART_TABLE: z.string().min(3).default("cityhome_carts"),
    SQS_ENDPOINT: z.string().url().optional(), // leave empty on AWS
    ORDER_QUEUE: z.string().min(3).default("cityhome-order-events"),
    MAIL_DIR: z.string().min(1).default(".mail"), // local emails are written here
    // Stripe, TEST MODE only: a live key stops the server. Without keys the shop runs, but cannot take payment.
    STRIPE_SECRET_KEY: z.string().regex(/^(sk|rk)_test_/, "must be a test mode key (sk_test_...)").optional(),
    STRIPE_PUBLISHABLE_KEY: z.string().regex(/^pk_test_/, "must be a test mode key (pk_test_...)").optional(),
    STRIPE_WEBHOOK_SECRET: z.string().regex(/^whsec_/, "must start with whsec_").optional(),
  })
  .superRefine((value, ctx) => {
    if (value.NODE_ENV !== "production") return;
    for (const name of ["DATABASE_URL", "JWT_SECRET", "WEB_ORIGIN"] as const) {
      if (!value[name]) ctx.addIssue({ code: "custom", path: [name], message: "is required in production" });
    }
  })
  .transform((value) => ({
    ...value,
    DATABASE_URL: value.DATABASE_URL ?? LOCAL.DATABASE_URL,
    JWT_SECRET: value.JWT_SECRET ?? LOCAL.JWT_SECRET,
    WEB_ORIGIN: value.WEB_ORIGIN ?? LOCAL.WEB_ORIGIN,
    DYNAMODB_ENDPOINT: value.DYNAMODB_ENDPOINT ?? (value.NODE_ENV === "production" ? undefined : LOCAL.DYNAMODB_ENDPOINT),
    REDIS_URL: value.REDIS_URL ?? (value.NODE_ENV === "production" ? undefined : LOCAL.REDIS_URL),
    SQS_ENDPOINT: value.SQS_ENDPOINT ?? (value.NODE_ENV === "production" ? undefined : LOCAL.SQS_ENDPOINT),
  }));

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    // Names and rules only, never the values: a value may be a secret.
    const problems = result.error.issues.map((issue) => `  - ${issue.path.join(".")}: ${issue.message.split(", received")[0]}`);
    throw new Error(`Invalid configuration:\n${problems.join("\n")}`);
  }
  return result.data;
}

export const env = parseEnv(process.env);
