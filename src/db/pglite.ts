import type { PGlite } from "@electric-sql/pglite";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/pglite";
import path from "node:path";

import { relations } from "./schemas/relations";

/**
 * Makes a PGlite instance look enough like the Supabase database for the
 * Drizzle migrations to apply unchanged. Dev and test only.
 *
 * The migrations reference two Supabase objects: `auth.users` (foreign keys)
 * and `auth.uid()` (RLS policies, which the app connection bypasses anyway).
 */
const AUTH_STUB = `
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY);
  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
    LANGUAGE sql STABLE AS 'SELECT NULL::uuid';
`;

/**
 * Users come from the hosted Supabase Auth and never exist in `auth.users`
 * here, so the foreign keys to it would reject every profile insert.
 */
// ponytail: re-dropped on every run; a future migration that drops one of these FKs by name will fail locally.
const DROP_AUTH_FOREIGN_KEYS = `
  DO $$
  DECLARE fk record;
  BEGIN
    FOR fk IN
      SELECT conrelid::regclass AS tbl, conname
      FROM pg_constraint
      WHERE contype = 'f' AND confrelid = 'auth.users'::regclass
    LOOP
      EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', fk.tbl, fk.conname);
    END LOOP;
  END $$;
`;

const MIGRATIONS_FOLDER = path.join(process.cwd(), "src/db/migrations");

/**
 * Drizzle's own migrator can't be used here: it sends each chunk as a prepared
 * statement, and the `triggers` migration is one multi-statement chunk.
 * `exec` uses the simple protocol, like drizzle-kit against Supabase does.
 * The bookkeeping table matches Drizzle's, so drizzle-kit agrees on what ran.
 */
async function migrate(pg: PGlite): Promise<void> {
  await pg.exec(`
    CREATE SCHEMA IF NOT EXISTS drizzle;
    CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at bigint,
      name text,
      applied_at timestamp with time zone DEFAULT now()
    );
  `);
  const applied = await pg.query<{ name: string }>(
    "SELECT name FROM drizzle.__drizzle_migrations",
  );
  const appliedNames = new Set(applied.rows.map((row) => row.name));
  const pending = readMigrationFiles({
    migrationsFolder: MIGRATIONS_FOLDER,
  }).filter((migration) => !appliedNames.has(migration.name!));

  await pg.transaction(async (tx) => {
    for (const migration of pending) {
      for (const statement of migration.sql) await tx.exec(statement);
      await tx.query(
        "INSERT INTO drizzle.__drizzle_migrations (hash, created_at, name) VALUES ($1, $2, $3)",
        [migration.hash, migration.folderMillis, migration.name],
      );
    }
  });
}

/** Applies the auth stub and all pending migrations. Idempotent. */
export async function preparePglite(pg: PGlite): Promise<void> {
  await pg.exec(AUTH_STUB);
  await migrate(pg);
  await pg.exec(DROP_AUTH_FOREIGN_KEYS);
}

/** A Drizzle handle over PGlite, shaped like the one in `connect.ts`. */
export function drizzlePglite(pg: PGlite) {
  return drizzle({ client: pg, relations });
}
