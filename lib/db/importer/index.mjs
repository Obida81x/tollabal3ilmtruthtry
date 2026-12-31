import pg from "pg";
import mysql from "mysql2/promise";
import { databaseConfig } from "../src/connection.ts";
import { transfer } from "./transfer.mjs";
process.env.TZ = "UTC";
const apply = process.argv.includes("--apply");
const source = new URL(process.env.PG_READONLY_URL);
const config = databaseConfig();
if (
  !["postgres:", "postgresql:"].includes(source.protocol) ||
  !source.hostname ||
  !source.username ||
  !source.pathname.slice(1)
)
  throw Error("PG_READONLY_URL required");
if (apply && process.env.CONFIRM_MYSQL_DATABASE !== config.database)
  throw Error("Confirm destination database");
const src = new pg.Client({
  host: source.hostname,
  port: Number(source.port || 5432),
  user: decodeURIComponent(source.username),
  password: decodeURIComponent(source.password),
  database: decodeURIComponent(source.pathname.slice(1)),
  ssl: ["localhost", "127.0.0.1"].includes(source.hostname)
    ? false
    : { rejectUnauthorized: true },
});
try {
  await src.connect();
  const dst = await mysql.createConnection({
    ...config,
    supportBigNumbers: true,
    bigNumberStrings: true,
  });
  try {
    const totals = await transfer(src, dst, {
      apply,
      includeSessions: process.argv.includes("--include-auth"),
    });
    console.table(totals);
    console.log(apply ? "Committed and checked" : "Checked then rolled back");
  } finally {
    await dst.end();
  }
} catch (e) {
  console.error(
    "Import failed. Keep the destination offline.",
    e.code || e.message?.split(":")[0],
  );
  process.exitCode = 1;
} finally {
  await src.end();
}
