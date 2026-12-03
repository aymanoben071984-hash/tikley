#!/usr/bin/env node
/**
 * Build command used on Vercel (see vercel.json).
 *
 * 1. Checks that every image the app uses is present (catches images lost
 *    when the project was copied or uploaded). Skip with SKIP_IMAGE_CHECK=1.
 * 2. Database schema updates are opt-in. Set PUSH_DB_ON_BUILD=1 to run
 *    drizzle-kit push; ordinary builds never mutate the production database.
 * 3. Runs `next build`.
 */
import "dotenv/config";
import { spawnSync } from "node:child_process";

const run = (cmd, args, env = process.env) => {
  const r = spawnSync(cmd, args, { stdio: "inherit", env, shell: process.platform === "win32" });
  return r.status ?? 1;
};
const fail = (msg) => {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
};

console.log("▶ Checking images…");
if (process.env.SKIP_IMAGE_CHECK === "1") {
  console.log("  skipped (SKIP_IMAGE_CHECK=1)");
} else if (run("node", ["scripts/check-images.mjs"]) !== 0) {
  fail(
    "Some images are missing or broken (list above). They were probably lost when the project was uploaded — push the full project with git (the GitHub website uploads at most 100 files at a time). To build anyway, set SKIP_IMAGE_CHECK=1.",
  );
}

console.log("\n▶ Database schema update…");
const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL;
if (process.env.SKIP_DB_PUSH === "1" || process.env.PUSH_DB_ON_BUILD !== "1") {
  console.log("  skipped (schema updates are opt-in; set PUSH_DB_ON_BUILD=1 to enable)");
} else if (!dbUrl) {
  fail("PUSH_DB_ON_BUILD=1 requires DATABASE_URL (or POSTGRES_URL).");
} else if (run("npx", ["drizzle-kit", "push", "--config=drizzle.prod.config.ts", "--force"], { ...process.env, DATABASE_URL: dbUrl }) !== 0) {
  fail("Could not update the database tables. Check that DATABASE_URL is correct and the database is reachable.");
}

console.log("\n▶ Building the app…");
process.exit(run("npx", ["next", "build"]));
