import "dotenv/config";
import { defineConfig } from "drizzle-kit";

// Defaults to the local PGlite server started by `pnpm db:local`.
// Set DATABASE_URL to target any other environment.
const LOCAL_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:5433/postgres";

export default defineConfig({
  out: "./src/db/migrations",
  schema: "./src/db/schemas/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? LOCAL_DATABASE_URL,
  },
});
