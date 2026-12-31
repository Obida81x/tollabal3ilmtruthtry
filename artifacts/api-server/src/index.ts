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

// لا ننفذ تغييرات على البنية عند تشغيل الخادم.
import {pool} from "@workspace/db";
const [ready]=await pool.query("SELECT version FROM tollab_schema WHERE version=1");
if(!Array.isArray(ready)||ready.length!==1)throw Error("Run MySQL setup on a new database");
// لا نؤخّر بدء الموقع أثناء التحقق من خدمة الإشعارات.
void configurePush();
app.listen(port, process.env.NODE_ENV==="test"?"127.0.0.1":"0.0.0.0", (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
