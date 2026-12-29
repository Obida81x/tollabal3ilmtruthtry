// تجربة الاستعادة في الذاكرة فقط. لا اتصال بقاعدة الإنتاج.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
const { PGlite } = createRequire(import.meta.url)(
  "../.test-tools/node_modules/@electric-sql/pglite",
);
test("استعادة نسخة قبل ترقية الاشتراكات والتحقق من بقاء الجلسات", async () => {
  const migration = await readFile(
    "../../lib/db/migrations/mobile-push.sql",
    "utf8",
  );
  const source = new PGlite();
  let restored;
  try {
    await source.exec(
      "CREATE TABLE user_tokens(id serial PRIMARY KEY); INSERT INTO user_tokens DEFAULT VALUES",
    );
    const snapshot = await source.dumpDataDir();
    await source.exec(migration);
    await source.exec("DELETE FROM user_tokens");
    restored = new PGlite({ loadDataDir: snapshot });
    assert.deepEqual(
      (await restored.query("SELECT id FROM user_tokens")).rows,
      [{ id: 1 }],
    );
    await restored.exec(migration);
    await restored.exec(migration);
    await restored.exec(
      "INSERT INTO mobile_push VALUES (1,repeat('x',60)); DELETE FROM user_tokens",
    );
    assert.equal(
      (await restored.query("SELECT * FROM mobile_push")).rows.length,
      0,
    );
  } finally {
    await source.close();
    await restored?.close();
  }
});
