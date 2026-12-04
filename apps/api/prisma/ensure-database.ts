// Creates the database named in DATABASE_URL when it does not exist yet. Used by the tests.
import { PrismaClient } from "@prisma/client";

async function main(): Promise<void> {
  const url = new URL(process.env.DATABASE_URL!);
  const name = url.pathname.slice(1);
  if (!/^[a-z0-9_]+$/.test(name)) throw new Error("Unexpected database name");
  url.pathname = "/postgres";
  const db = new PrismaClient({ datasourceUrl: url.toString() });
  try {
    const found = await db.$queryRaw<unknown[]>`SELECT 1 FROM pg_database WHERE datname = ${name}`;
    if (found.length === 0) await db.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  } finally {
    await db.$disconnect();
  }
}

void main();
