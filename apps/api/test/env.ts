// Runs before each test file, before the app is imported. Only a database ending in "_test" is ever used.
const url = new URL(process.env.TEST_DATABASE_URL ?? "postgresql://cityhome:cityhome_local_dev@localhost:5434/cityhome_test");
if (!url.pathname.endsWith("_test")) throw new Error(`Refusing to run tests on "${url.pathname.slice(1)}": the name must end in _test`);

process.env.NODE_ENV = "test";
process.env.DATABASE_URL = url.toString();
process.env.CART_TABLE = "cityhome_carts_test";
// No real Stripe in tests: a fake gateway, and a made-up secret to sign test webhooks with.
delete process.env.STRIPE_SECRET_KEY;
delete process.env.STRIPE_PUBLISHABLE_KEY;
process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_only_not_a_real_secret";
// Redis database 15 is for tests only: they empty it.
process.env.REDIS_URL = process.env.TEST_REDIS_URL ?? "redis://localhost:6380/15";
if (!process.env.REDIS_URL.endsWith("/15")) throw new Error("TEST_REDIS_URL must end in /15: the tests empty that database");
