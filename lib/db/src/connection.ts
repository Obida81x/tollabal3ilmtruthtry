import type { PoolOptions } from "mysql2/promise";
import { readFileSync } from "node:fs";
// فصل إعدادات التجربة عن اتصال PostgreSQL ومنع إرسال بيانات الاعتماد دون تشفير عبر الشبكة.
export function databaseConfig(
  value = process.env.MYSQL_DATABASE_URL,
): PoolOptions {
  if (!value) throw Error("MYSQL_DATABASE_URL required");
  const u = new URL(value);
  if (
    u.protocol !== "mysql:" ||
    !u.username ||
    !u.hostname ||
    !/^\/[A-Za-z0-9_-]+$/.test(u.pathname) ||
    u.search ||
    u.hash
  )
    throw Error("Use mysql://user:password@host:3306/database");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  const ca = process.env.MYSQL_CA_FILE;
  const key = process.env.MYSQL_LOCAL_PUBLIC_KEY;
  return {
    host: u.hostname.replace(/^\[|\]$/g, ""),
    port: Number(u.port || 3306),
    database: u.pathname.slice(1),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    timezone: "Z",
    charset: "utf8mb4_0900_as_cs",
    decimalNumbers: true,
    connectionLimit: 8,
    queueLimit: 100,
    multipleStatements: false,
    ...(!local || ca
      ? {
          ssl: {
            rejectUnauthorized: true,
            verifyIdentity: true,
            ...(ca ? { ca: readFileSync(ca) } : {}),
          },
        }
      : key
        ? { serverPublicKey: readFileSync(key, "utf8") }
        : {}),
  };
}
