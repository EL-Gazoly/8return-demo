import { execSync } from "node:child_process";
import { E2E_DATABASE_URL, prepareDatabase } from "../scripts/db-utils";

/** Fresh e2e database with seed data relative to "now" before every run. */
export default async function globalSetup(): Promise<void> {
  await prepareDatabase(E2E_DATABASE_URL);
  execSync("npx tsx prisma/seed.ts", {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL, WINDOW_TIME_ZONE: "Europe/Brussels" },
  });
}
