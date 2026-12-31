// شغّل فقط على خادم MySQL محلي مخصص للاختبارات. لا يستخدم عنوان التطبيق أو بياناته.
import mysql from "mysql2/promise";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const port = Number(process.env.MYSQL_TEST_PORT);
if (!port || !process.env.MYSQL_TEST_USER)
  throw Error("Local MYSQL_TEST_PORT and MYSQL_TEST_USER required");
const database = "tollab_test_" + randomBytes(8).toString("hex");
const address = new URL("mysql://127.0.0.1:" + port + "/" + database);
address.username = process.env.MYSQL_TEST_USER;
address.password = process.env.MYSQL_TEST_PASSWORD || "";
const db = await mysql.createConnection({
  host: "127.0.0.1",
  port,
  user: process.env.MYSQL_TEST_USER,
  password: process.env.MYSQL_TEST_PASSWORD || "",
  ...(process.env.MYSQL_LOCAL_PUBLIC_KEY
    ? {
        serverPublicKey: await readFile(
          process.env.MYSQL_LOCAL_PUBLIC_KEY,
          "utf8",
        ),
      }
    : {}),
});
const dir = await mkdtemp(join(tmpdir(), "tollab-test-"));
const http = String(35000 + (randomBytes(2).readUInt16BE() % 15000));
const env = {
  PATH: process.env.PATH,
  SystemRoot: process.env.SystemRoot,
  NODE_ENV: "test",
  PORT: http,
  SESSION_SECRET: randomBytes(32).toString("hex"),
  MYSQL_DATABASE_URL: address.href,
  MYSQL_LOCAL_PUBLIC_KEY: process.env.MYSQL_LOCAL_PUBLIC_KEY,
  MYSQL_SMOKE_DIR: dir,
  LOG_LEVEL: "error",
};
const start = (...args) =>
  spawn(process.execPath, args, {
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    env,
    stdio: "inherit",
  });
let server,
  created = false;
try {
  await db.query(
    "CREATE DATABASE " +
      database +
      " CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs",
  );
  created = true;
  if ((await once(start("setup.mjs"), "exit"))[0] !== 0)
    throw Error("Setup failed");
  server = start(
    "-r",
    "./verify/providers.cjs",
    "../../artifacts/api-server/dist/index.mjs",
  );
  let ready = false;
  for (let i = 0; i < 80; i++) {
    if (server.exitCode !== null) throw Error("Server failed");
    try {
      const r = await fetch("http://127.0.0.1:" + http + "/api/healthz/db");
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!ready || server.exitCode !== null) throw Error("Server not ready");
  if ((await once(start("verify/requests.cjs"), "exit"))[0] !== 0)
    throw Error("API checks failed");
} finally {
  if (server && server.exitCode === null) {
    const exit = once(server, "exit");
    server.kill();
    await exit;
  }
  try {
    if (created) await db.query("DROP DATABASE " + database);
  } finally {
    await db.end();
    await rm(dir, { recursive: true, force: true });
  }
}
