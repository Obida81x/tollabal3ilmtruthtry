import { drizzle } from "drizzle-orm/mysql2";
import mysql, { type ResultSetHeader } from "mysql2/promise";
import { eq, type SQL } from "drizzle-orm";
import type { MySqlTable, MySqlColumn } from "drizzle-orm/mysql-core";
import * as schema from "./schema";
import { databaseConfig } from "./connection";
export const pool = mysql.createPool(databaseConfig());
pool.pool.on("connection", (conn) => {
  conn.query("SET time_zone = '+00:00'", (err) => {
    if (err) conn.destroy();
  });
});
export const db = drizzle(pool, { schema, mode: "default" });
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Runner = Tx | typeof db;
export async function run(runner: Runner, query: SQL) {
  const [result] = await runner.execute(query);
  const header = result as ResultSetHeader;
  return {
    rows: Array.isArray(result) ? (result as Record<string, unknown>[]) : [],
    changed: header.affectedRows ?? 0,
    id: header.insertId ?? 0,
  };
}
type Table = MySqlTable & { id: MySqlColumn };
export async function insertOne<T extends Table>(
  runner: Runner,
  table: T,
  values: T["$inferInsert"],
): Promise<T["$inferSelect"][]> {
  if (runner === db)
    return db.transaction((tx) => insertOne(tx, table, values));
  const [header] = await runner.insert(table).values(values);
  if (!header.insertId) throw Error("Missing inserted ID");
  return (await runner
    .select()
    .from(table as Table)
    .where(eq(table.id, header.insertId))) as T["$inferSelect"][];
}
// يقفل الصف قبل تعديل حالته حتى لا تقبل موافقتان متزامنتان الطلب نفسه.
export async function updateOne<T extends Table>(
  runner: Runner,
  table: T,
  values: Partial<T["$inferInsert"]>,
  where: SQL | undefined,
): Promise<T["$inferSelect"][]> {
  if (!where) throw Error("Missing predicate");
  async function change(tx: Tx) {
    const [row] = await tx
      .select({ id: table.id })
      .from(table as Table)
      .where(where)
      .limit(1)
      .for("update");
    if (!row) return [];
    const match = eq(table.id, row.id);
    await tx.update(table).set(values).where(match);
    return (await tx
      .select()
      .from(table as Table)
      .where(match)) as T["$inferSelect"][];
  }
  return runner === db ? db.transaction(change) : change(runner as Tx);
}
export function duplicate(error: unknown) {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === "ER_DUP_ENTRY" || e?.cause?.code === "ER_DUP_ENTRY";
}
export * from "./schema";
