// Direct database access for test setup and cleanup only.
import "dotenv/config";
import pg from "pg";

const url = process.env.DATABASE_URL ?? "";
if (!/localhost|127\.0\.0\.1/.test(url) && process.env.E2E_ALLOW_REMOTE_DB !== "1") {
  throw new Error("E2E tests only run against a local database. Set DATABASE_URL to a local one.");
}

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query(text, params)).rows as T[];
  } finally {
    await client.end();
  }
}
