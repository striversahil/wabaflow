import { Pool } from "pg";
import type { QueryResult, QueryResultRow } from "pg";
import { SCHEMA } from "./schema";
import { seedDatabase } from "./seed";

type GlobalDb = {
  __waPool?: Pool;
  __waInit?: Promise<void>;
};

const globalDb = globalThis as unknown as GlobalDb;

export function getPool(): Pool {
  if (!globalDb.__waPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured");
    }
    globalDb.__waPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30000,
    });
  }
  return globalDb.__waPool;
}

export async function initDb(): Promise<void> {
  if (!globalDb.__waInit) {
    globalDb.__waInit = (async () => {
      await getPool().query(SCHEMA);
      await seedDatabase(getPool());
    })().catch((error) => {
      globalDb.__waInit = undefined;
      throw error;
    });
  }
  return globalDb.__waInit;
}

export async function q<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  await initDb();
  return getPool().query<T>(text, params as never[]);
}

export async function one<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T | null> {
  const result = await q<T>(text, params);
  return result.rows[0] ?? null;
}

export async function tx<T>(fn: (client: Pool) => Promise<T>): Promise<T> {
  await initDb();
  const client = getPool();
  await client.query("BEGIN");
  try {
    const value = await fn(client);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}
