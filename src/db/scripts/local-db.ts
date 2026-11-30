/**
 * Local Postgres without Docker: PGlite persisted to `.pglite/`, served over
 * the Postgres wire protocol so `connect.ts` and drizzle-kit work unchanged.
 *
 *   pnpm db:local             # server only (e.g. for db:studio)
 *   pnpm dev:local            # server + `next dev` with DATABASE_URL set
 *
 * Auth still comes from the hosted Supabase project in `.env.local`.
 */
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { spawn } from "node:child_process";

import { preparePglite } from "@/db/pglite";

const DATA_DIR = process.env.PGLITE_DIR ?? ".pglite";
const PORT = Number(process.env.PGLITE_PORT ?? 5433);
const DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${PORT}/postgres`;

async function main() {
  const pg = await PGlite.create(DATA_DIR);
  await preparePglite(pg);

  // Multiplexed onto PGlite's single connection; enough for postgres-js's pool.
  const server = new PGLiteSocketServer({
    db: pg,
    port: PORT,
    maxConnections: 10,
  });
  await server.start();
  console.log(`PGlite (${DATA_DIR}) listening: ${DATABASE_URL}`);

  let child: ReturnType<typeof spawn> | undefined;
  const shutdown = async (code = 0) => {
    // Own process group, so `pnpm dev` and the `next` it spawns stop together.
    if (child?.pid && child.exitCode === null)
      process.kill(-child.pid, "SIGTERM");
    await server.stop();
    await pg.close();
    process.exit(code);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());

  const command = process.argv.slice(2);
  if (command.length > 0) {
    child = spawn(command[0], command.slice(1), {
      stdio: "inherit",
      detached: true,
      env: { ...process.env, DATABASE_URL },
    });
    child.on("exit", (code) => void shutdown(code ?? 0));
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
