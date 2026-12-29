import { configurePush } from "./lib/push";
import app from "./app";
import { logger } from "./lib/logger";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// بداية ترقية الحماية قبل استقبال الطلبات. الفشل يوقف النسخة الجديدة دون طباعة بيانات الاتصال.
import { pool } from "@workspace/db";
declare const __ACCOUNT_SQL__: string;
try {
  await pool.query(__ACCOUNT_SQL__);
  logger.info("Account security schema ready");
} catch {
  logger.error("Account security migration failed");
  process.exit(1);
}
// نهاية الترقية
// لا نؤخّر بدء الموقع أثناء التحقق من خدمة الإشعارات.
void configurePush();
app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
