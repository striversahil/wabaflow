import { getCloudflareContext } from "@opennextjs/cloudflare";
import { SCHEMA } from "./schema";
import { seedDatabase, type D1Database } from "./seed";

export type { D1Database } from "./seed";

type GlobalDb = {
  __apInit?: Promise<void>;
};

const globalDb = globalThis as unknown as GlobalDb;

const JSON_COLUMNS = new Set([
  "value",
  "buttons",
  "samples",
  "headers",
  "mapping",
  "errors",
  "raw",
  "params",
  "payload",
]);

const BOOLEAN_COLUMNS = new Set(["window_open", "opted_out", "opted_in", "has_token"]);

const ISO_NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

export function getD1(): D1Database {
  const { env } = getCloudflareContext();
  const db = (env as { DB?: D1Database }).DB;
  if (!db) {
    throw new Error("Cloudflare D1 binding DB is not configured. Redeploy the Worker with the DB binding.");
  }
  return db;
}

export async function initDb(): Promise<void> {
  if (!globalDb.__apInit) {
    globalDb.__apInit = (async () => {
      const db = getD1();
      const table = await db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'")
        .first<{ name: string }>();
      if (!table) {
        await db.exec(SCHEMA);
      } else {
        // Additive migrations for databases created before these tables existed.
        await db.exec(
          "CREATE TABLE IF NOT EXISTS media_assets (id TEXT PRIMARY KEY, filename TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);"
        );
      }
      const user = await db.prepare("SELECT COUNT(*) AS count FROM users").first<{ count: number }>();
      if (!user || Number(user.count) === 0) {
        await seedDatabase(db);
      }
    })().catch((error) => {
      globalDb.__apInit = undefined;
      throw error;
    });
  }
  return globalDb.__apInit;
}

function bindable(value: unknown): unknown {
  if (value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value !== null && typeof value === "object" && !(value instanceof ArrayBuffer)) {
    return JSON.stringify(value);
  }
  return value;
}

export function sqlAndParams(text: string, params: unknown[] = []): { sql: string; values: unknown[] } {
  const normalized = text
    .replace(/::(?:jsonb|text|integer|int|boolean|numeric(?:\(\d+,\d+\))?)/gi, "")
    .replace(/\bGREATEST\s*\(/gi, "MAX(")
    .replace(/\bLEAST\s*\(/gi, "MIN(")
    .replace(/\bnow\s*\(\s*\)/gi, ISO_NOW)
    .replace(/\bCURRENT_TIMESTAMP\b/gi, ISO_NOW);

  const values: unknown[] = [];
  const sql = normalized.replace(/\$(\d+)/g, (_match, rawIndex: string) => {
    values.push(bindable(params[Number(rawIndex) - 1]));
    return "?";
  });

  if (values.length === 0 && params.length > 0) {
    for (const value of params) values.push(bindable(value));
  }

  return { sql, values };
}

function parseRow(row: Record<string, unknown>): Record<string, unknown> {
  const parsed: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (BOOLEAN_COLUMNS.has(key)) {
      parsed[key] = Boolean(value);
      continue;
    }
    if (typeof value === "string" && /_at$/.test(key) && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
      parsed[key] = value.replace(" ", "T") + "Z";
      continue;
    }
    if (JSON_COLUMNS.has(key) && typeof value === "string" && value.length > 0) {
      try {
        parsed[key] = JSON.parse(value);
        continue;
      } catch {
        // Keep non-JSON values as-is.
      }
    }
    parsed[key] = value;
  }
  return parsed;
}

export interface QueryResult<T> {
  rows: T[];
}

export async function q<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  await initDb();
  const { sql, values } = sqlAndParams(text, params);
  const statement = getD1().prepare(sql);
  const result = await (values.length > 0 ? statement.bind(...values) : statement).all();
  return {
    rows: (result.results ?? []).map((row) => parseRow(row)) as T[],
  };
}

export async function one<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<T | null> {
  const result = await q<T>(text, params);
  return result.rows[0] ?? null;
}
