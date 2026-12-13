import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

function parts(url: string): { admin: string; name: string } {
  const u = new URL(url);
  const name = u.pathname.replace(/^\//, "");
  u.pathname = "/postgres";
  return { admin: u.toString(), name };
}

/** Creates the database named in `url` if it does not exist yet, then applies all migrations. */
export async function prepareDatabase(url: string): Promise<void> {
  const { admin, name } = parts(url);
  if (!/^[a-z0-9_]+$/i.test(name)) throw new Error(`Unsafe database name: ${name}`);
  const client = new PrismaClient({ datasources: { db: { url: admin } } });
  try {
    const rows = await client.$queryRaw<{ n: number }[]>`SELECT 1 AS n FROM pg_database WHERE datname = ${name}`;
    if (rows.length === 0) await client.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  } finally {
    await client.$disconnect();
  }
  execSync("npx prisma migrate deploy", {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
  });
}

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://returns:returns@localhost:55432/returns_test?schema=public";
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgresql://returns:returns@localhost:55432/returns_e2e?schema=public";
