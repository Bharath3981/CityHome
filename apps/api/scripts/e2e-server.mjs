/* global process, URL */
// The API for the end-to-end tests: a clean TEST database, its own port, and no Stripe keys.
import { execFileSync, spawn } from "node:child_process";

const database = process.env.TEST_DATABASE_URL ?? "postgresql://cityhome:cityhome_local_dev@localhost:5434/cityhome_test";
const redis = process.env.TEST_REDIS_URL ?? "redis://localhost:6380/15";
if (!new URL(database).pathname.endsWith("_test") || !redis.endsWith("/15")) throw new Error("The end-to-end tests only use the test database and Redis database 15");

const env = {
  ...process.env,
  NODE_ENV: "development",
  PORT: "5201",
  LOG_LEVEL: "warn",
  DATABASE_URL: database,
  REDIS_URL: redis,
  CART_TABLE: "cityhome_carts_test",
  WEB_ORIGIN: "http://localhost:3201",
};
for (const name of ["STRIPE_SECRET_KEY", "STRIPE_PUBLISHABLE_KEY", "STRIPE_WEBHOOK_SECRET"]) delete env[name];

const run = (command, args, input) => execFileSync(`node_modules/.bin/${command}`, args, { env, input, stdio: ["pipe", "inherit", "inherit"] });
run("tsx", ["prisma/ensure-database.ts"]);
run("prisma", ["migrate", "deploy"]);
run("prisma", ["db", "execute", "--stdin", "--schema", "prisma/schema.prisma"], "TRUNCATE customer_order, idempotency_key, delivery_day, webhook_event, outbox, processed_message, audit_log, review, wishlist_item, auth_session CASCADE; UPDATE inventory SET reserved = 0;");
run("tsx", ["prisma/seed.ts"]);
run("tsx", ["scripts/cart-setup.ts"]);
execFileSync("node", ["-e", "const R=require('ioredis');const r=new R(process.argv[1]);r.flushdb().then(()=>r.quit())", redis]);

const server = spawn("node_modules/.bin/tsx", ["src/server.ts"], { env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
