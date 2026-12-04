import { parseEnv } from "../src/config/env.js";

describe("parseEnv", () => {
  it("has defaults, so a new clone runs without a .env file", () => {
    expect(parseEnv({})).toEqual({ NODE_ENV: "development", PORT: 5200, LOG_LEVEL: "info" });
  });

  it("names the wrong setting without repeating its value", () => {
    expect(() => parseEnv({ PORT: "abc", LOG_LEVEL: "sk_secret_value" })).toThrow(/PORT/);
    expect(() => parseEnv({ LOG_LEVEL: "sk_secret_value" })).not.toThrow(/sk_secret_value/);
  });
});
