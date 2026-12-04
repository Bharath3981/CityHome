// Runs once: create, migrate and fill the test database. Jest loads this file without the app's path mapping, so it
// imports nothing from the project.
import { execFileSync } from "node:child_process";

export default function globalSetup(): void {
  // The same rule as test/env.ts: only a database whose name ends in "_test" may be wiped.
  const url = new URL(process.env.TEST_DATABASE_URL ?? "postgresql://cityhome:cityhome_local_dev@localhost:5434/cityhome_test");
  if (!url.pathname.endsWith("_test")) throw new Error(`Refusing to run tests on "${url.pathname.slice(1)}": the name must end in _test`);
  const env = { ...process.env, DATABASE_URL: url.toString(), NODE_ENV: "test", CART_TABLE: "cityhome_carts_test" };
  const run = (command: string, args: string[]) => execFileSync(`node_modules/.bin/${command}`, args, { env, stdio: "pipe" });
  run("tsx", ["prisma/ensure-database.ts"]);
  run("prisma", ["migrate", "deploy"]);
  // Orders of the last run would stop the demo seed.
  execFileSync("node_modules/.bin/prisma", ["db", "execute", "--stdin", "--schema", "prisma/schema.prisma"], {
    env,
    input: "TRUNCATE customer_order, idempotency_key, delivery_day, webhook_event, outbox, processed_message CASCADE;",
    stdio: ["pipe", "pipe", "pipe"],
  });
  run("tsx", ["prisma/seed.ts"]);
  run("tsx", ["scripts/cart-setup.ts"]);
}
