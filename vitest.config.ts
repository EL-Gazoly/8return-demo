import path from "node:path";
import { defineConfig } from "vitest/config";
import { TEST_DATABASE_URL } from "./scripts/db-utils";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(process.cwd(), "src") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    fileParallelism: false,
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      // Test-only values: they exist solely so the env schema validates under Vitest.
      SESSION_SECRET: "test-session-secret-test-session-secret",
      OPS_USER: "ops",
      OPS_PASSWORD: "test-ops-password",
      WINDOW_TIME_ZONE: "Europe/Brussels",
    },
  },
});
