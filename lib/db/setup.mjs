import { readFile } from "node:fs/promises";
import mysql from "mysql2/promise";
import { databaseConfig } from "./src/connection.ts";
// تهيئة قاعدة فارغة فقط. لا نحذف ولا نعيد إنشاء جداول مستخدمة.
const db = await mysql.createConnection(databaseConfig());
try {
  const [[info]] = await db.query(
    "SELECT VERSION() AS v,@@default_storage_engine AS engine,@@collation_database AS collation",
  );
  if (
    !/^8\./.test(info.v) ||
    info.engine !== "InnoDB" ||
    info.collation !== "utf8mb4_0900_as_cs"
  )
    throw Error("Use MySQL 8.4, InnoDB, utf8mb4_0900_as_cs");
  const [tables] = await db.query("SHOW TABLES");
  if (tables.length) throw Error("Refusing nonempty database");
  for (const filename of ["generated/0000_initial.sql", "extra.sql"]) {
    const sql = await readFile(
      new URL("./mysql/" + filename, import.meta.url),
      "utf8",
    );
    for (const query of sql
      .replaceAll("--> statement-breakpoint", "")
      .split(/;\s*(?:\n|$)/)) {
      if (query.trim()) await db.query(query);
    }
  }
  console.log("Created", (await db.query("SHOW TABLES"))[0].length, "tables");
} finally {
  await db.end();
}
