import { Pool, type PoolClient } from "pg";

const globalForPool = globalThis as unknown as { __pgPool?: Pool };

export const pool: Pool =
  globalForPool.__pgPool ??
  (globalForPool.__pgPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 }));

export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool.query(text, params);
  return res.rows as T[];
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}
