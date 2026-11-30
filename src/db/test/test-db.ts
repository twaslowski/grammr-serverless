/**
 * A fresh, migrated in-memory Postgres per test file. PGlite needs
 * `--experimental-vm-modules` under Jest; `pnpm test` sets it. Tests touching it need
 * `@jest-environment node`, and route `@/db/connect` to it:
 *
 *   let mockDb: TestDb;
 *   jest.mock("@/db/connect", () => ({ get db() { return mockDb; } }));
 *   beforeAll(async () => { mockDb = await createTestDb(); });
 *   afterAll(() => mockDb.$client.close());
 */
import { PGlite } from "@electric-sql/pglite";

import { drizzlePglite, preparePglite } from "@/db/pglite";

export type TestDb = ReturnType<typeof drizzlePglite>;

export async function createTestDb(): Promise<TestDb> {
  const pg = new PGlite();
  await preparePglite(pg);
  return drizzlePglite(pg);
}
