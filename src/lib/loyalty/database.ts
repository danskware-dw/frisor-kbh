import type { PoolClient } from "pg";
import { getDb } from "../db/client";
import { LoyaltyError, type MemberRow } from "./types";
import { requireLoyalty } from "./config";
export type Connection = Pick<PoolClient, "query">;
export async function transaction<T>(
  work: (tx: PoolClient) => Promise<T>,
): Promise<T> {
  const tx = await getDb().$client.connect();
  try {
    await tx.query("BEGIN");
    const result = await work(tx);
    await tx.query("COMMIT");
    return result;
  } catch (error) {
    await tx.query("ROLLBACK");
    throw error;
  } finally {
    tx.release();
  }
}
export function validId(id: string) {
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id,
    )
  )
    throw new LoyaltyError("Ugyldig reference.");
}
export async function authorizeActor(tx: Connection, id: string) {
  validId(id);
  const { rows } = await tx.query(
    "SELECT id FROM admin_users WHERE id=$1 AND is_active=true AND role='admin'",
    [id],
  );
  if (!rows.length)
    throw new LoyaltyError(
      "Kun en aktiv administrator kan godkende besøg.",
      403,
    );
}
export async function lockMember(
  tx: Connection,
  id: string,
): Promise<MemberRow> {
  requireLoyalty();
  validId(id);
  const { rows } = await tx.query<MemberRow>(
    "SELECT * FROM loyalty_members WHERE id=$1 FOR UPDATE",
    [id],
  );
  if (!rows[0]?.active) throw new LoyaltyError("Kunden blev ikke fundet.", 404);
  return rows[0];
}
