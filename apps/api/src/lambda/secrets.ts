// Runs before the app is imported: config/env.ts reads process.env once, so the secrets must be there first.
// Nothing here may import the app.
import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";

type Read = (arn: string) => Promise<Record<string, unknown>>;

const readSecret: Read = async (arn) => {
  const out = await new SecretsManagerClient({}).send(new GetSecretValueCommand({ SecretId: arn }));
  return JSON.parse(out.SecretString!) as Record<string, unknown>;
};

export async function loadSecrets(target: Record<string, string | undefined> = process.env, read: Read = readSecret): Promise<void> {
  if (target.APP_SECRET_ARN) {
    for (const [name, value] of Object.entries(await read(target.APP_SECRET_ARN))) {
      if (typeof value === "string" && value) target[name] = value; // empty: not set yet
    }
  }
  if (target.DB_SECRET_ARN) {
    const db = await read(target.DB_SECRET_ARN);
    const part = (name: string) => encodeURIComponent(String(db[name]));
    // few connections per function: every running copy of a Lambda has its own pool
    target.DATABASE_URL = `postgresql://${part("username")}:${part("password")}@${String(db.host)}:${String(db.port)}/${part("dbname")}?sslmode=require&connection_limit=2`;
  }
}

// Loaded once per running copy. A failure is not remembered, so the next call tries again.
export function once<T>(start: () => Promise<T>): () => Promise<T> {
  let result: Promise<T> | undefined;
  return () =>
    (result ??= start().catch((error: unknown) => {
      result = undefined;
      throw error;
    }));
}
