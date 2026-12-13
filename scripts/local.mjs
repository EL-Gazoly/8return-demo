#!/usr/bin/env node
// One command to run everything locally: `npm run local`
//   1. creates .env (with generated secrets) if missing
//   2. starts PostgreSQL via Docker Compose and waits until it is healthy
//   3. applies migrations, seeds demo data if the database is empty
//   4. starts the Next.js dev server (pass --no-start to stop after step 3)
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const noStart = process.argv.includes("--no-start");

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: "inherit" });
  if (r.status !== 0) {
    console.error(`\n✖ \`${cmd} ${args.join(" ")}\` failed.`);
    process.exit(r.status ?? 1);
  }
}

let opsPassword = null;
if (!existsSync(".env")) {
  copyFileSync(".env.example", ".env");
  opsPassword = randomBytes(12).toString("hex");
  const env = readFileSync(".env", "utf8")
    .replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET="${randomBytes(32).toString("hex")}"`)
    .replace(/^OPS_PASSWORD=.*$/m, `OPS_PASSWORD="${opsPassword}"`);
  writeFileSync(".env", env);
  console.log("✔ Created .env with freshly generated secrets (it is git-ignored).");
}

if (spawnSync("docker", ["info"], { stdio: "ignore" }).status !== 0) {
  console.error("✖ Docker is not running. Start Docker Desktop (or the Docker daemon) and run `npm run local` again.");
  process.exit(1);
}

run("docker", ["compose", "up", "-d", "--wait", "db"]);
run("npx", ["prisma", "migrate", "deploy"]);
run("npx", ["tsx", "--env-file=.env", "prisma/seed.ts", "--if-empty"]);

const env = readFileSync(".env", "utf8");
const user = /^OPS_USER="?([^"\n]*)"?$/m.exec(env)?.[1] || "ops";
console.log("\n──────────────────────────────────────────────────────────────");
console.log(" Shopper portal : http://localhost:3000");
console.log("   try order #1001 with anna.schmidt@example.com");
console.log(" Merchant ops   : http://localhost:3000/ops   (HTTP Basic auth)");
console.log(`   user ${user}, password ${opsPassword ?? "see OPS_PASSWORD in .env"}`);
console.log(" Emails         : logged to this console (set RESEND_API_KEY to really send)");
console.log("──────────────────────────────────────────────────────────────\n");

if (noStart) process.exit(0);

const dev = spawn("npx", ["next", "dev", "-p", "3000"], { stdio: "inherit" });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => dev.kill(sig));
dev.on("exit", (code) => process.exit(code ?? 0));
