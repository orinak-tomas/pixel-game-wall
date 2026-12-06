import type { PoolClient } from "pg";

export class InsufficientCredits extends Error {
  constructor() {
    super("Not enough credits");
  }
}

/** Take units from a user's balance inside a transaction. Throws InsufficientCredits. */
export async function spendUnits(c: PoolClient, userId: number, units: number, reason: string, ref?: string) {
  const res = await c.query(
    "update users set balance_units = balance_units - $1 where id = $2 and balance_units >= $1 returning balance_units",
    [units, userId],
  );
  if (res.rowCount === 0) throw new InsufficientCredits();
  await c.query("insert into ledger (user_id, delta_units, reason, ref) values ($1, $2, $3, $4)", [
    userId,
    -units,
    reason,
    ref ?? null,
  ]);
  return res.rows[0].balance_units as number;
}

export async function grantUnits(c: PoolClient, userId: number, units: number, reason: string, ref?: string) {
  const res = await c.query(
    "update users set balance_units = balance_units + $1 where id = $2 returning balance_units",
    [units, userId],
  );
  await c.query("insert into ledger (user_id, delta_units, reason, ref) values ($1, $2, $3, $4)", [
    userId,
    units,
    reason,
    ref ?? null,
  ]);
  return res.rows[0].balance_units as number;
}
