import type { PoolConfig } from "pg";

// بداية إعداد الاتصال: نتحقق من الرابط من دون طباعته لأنه يحتوي على بيانات الدخول.
export function databaseConfig(
  raw: string,
  environment = process.env.NODE_ENV,
): PoolConfig {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Invalid database configuration");
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname) {
    throw new Error("Expected a PostgreSQL server address");
  }

  // لا تسمح لخيارات الرابط باستبدال سياسة TLS أو اسم الخادم لدى مكتبة pg.
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const plainLocal =
    local &&
    (environment === "development" || environment === "test") &&
    url.searchParams.get("sslmode") === "disable";
  for (const name of [...url.searchParams.keys()]) {
    if (
      /^(ssl.*|uselibpqcompat|host|hostaddr|servername|connectionstring)$/i.test(
        name,
      )
    ) {
      url.searchParams.delete(name);
    }
  }
  return {
    connectionString: url.href,
    ssl: plainLocal ? false : { rejectUnauthorized: true },
  };
}
// نهاية إعداد الاتصال
