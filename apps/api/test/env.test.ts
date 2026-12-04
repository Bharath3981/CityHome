import { parseEnv } from "../src/config/env.js";

describe("parseEnv", () => {
  it("has defaults, so a new clone runs without a .env file", () => {
    expect(parseEnv({})).toMatchObject({ NODE_ENV: "development", PORT: 5200, LOG_LEVEL: "info", DATABASE_URL: expect.stringContaining("localhost:5434") });
  });

  it("has no default database in production", () => {
    for (const name of [/DATABASE_URL/, /JWT_SECRET/, /WEB_ORIGIN/]) expect(() => parseEnv({ NODE_ENV: "production" })).toThrow(name);
  });

  it("names the wrong setting without repeating its value", () => {
    expect(() => parseEnv({ PORT: "abc", LOG_LEVEL: "sk_secret_value" })).toThrow(/PORT/);
    expect(() => parseEnv({ LOG_LEVEL: "sk_secret_value" })).not.toThrow(/sk_secret_value/);
  });

  it("refuses a live Stripe key without showing it", () => {
    expect(() => parseEnv({ STRIPE_SECRET_KEY: "sk_live_abc123" })).toThrow(/STRIPE_SECRET_KEY: must be a test mode key/);
    expect(() => parseEnv({ STRIPE_SECRET_KEY: "sk_live_abc123" })).not.toThrow(/abc123/);
  });
});
