import { defineConfig } from "drizzle-kit";

/**
 * D1 schema generation config only.
 * Remote credentials and a database ID are intentionally not embedded here.
 */
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/d1-schema.ts",
  out: "./src/db/d1-migrations/generated",
});
