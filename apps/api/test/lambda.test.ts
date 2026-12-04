import { loadSecrets, once } from "../src/lambda/secrets.js";

it("puts secrets into the settings and builds a safe database address", async () => {
  const target: Record<string, string | undefined> = { APP_SECRET_ARN: "app", DB_SECRET_ARN: "db" };
  await loadSecrets(target, async (arn) =>
    arn === "app" ? { JWT_SECRET: "x".repeat(32), STRIPE_SECRET_KEY: "" } : { username: "shop", password: "p@ss/w:rd#", host: "db.local", port: 5432, dbname: "cityhome" },
  );
  expect(target.JWT_SECRET).toHaveLength(32);
  expect("STRIPE_SECRET_KEY" in target).toBe(false); // an empty value would fail the settings check
  expect(new URL(target.DATABASE_URL!).hostname).toBe("db.local");
  expect(decodeURIComponent(new URL(target.DATABASE_URL!).password)).toBe("p@ss/w:rd#");
});

it("loads once, but tries again after a failure", async () => {
  let calls = 0;
  const ready = once(async () => {
    if (++calls === 1) throw new Error("not yet");
    return calls;
  });
  await expect(ready()).rejects.toThrow("not yet");
  expect(await Promise.all([ready(), ready()])).toEqual([2, 2]);
});
