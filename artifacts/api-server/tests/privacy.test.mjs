// بداية تجهيز الاختبار المعزول. شغّل من artifacts/api-server بعد تثبيت حزم المشروع.
// npm install --prefix .test-tools --ignore-scripts @electric-sql/pglite@0.3.14
// NODE_PATH=.test-tools/node_modules node --test tests/privacy.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { build } from "esbuild";
import express from "express";
import nodemailer from "nodemailer";
import { once } from "node:events";
import { randomUUID } from "node:crypto";

// لا نستورد مدخل قاعدة الإنتاج. نربط المخططات بقاعدة مؤقتة داخل الذاكرة فقط.
const require = createRequire(import.meta.url);
const { drizzle } = require("drizzle-orm/pglite");
const { PGlite } = require("../.test-tools/node_modules/@electric-sql/pglite");
const pg = new PGlite();
process.env.NODE_ENV = "production";
process.env.SESSION_SECRET = randomUUID();
delete process.env.DATABASE_URL;
process.env.GMAIL_USER = "sender@example.test";
process.env.GMAIL_APP_PASSWORD = randomUUID();
const mail = [];
let failedRecipient;
nodemailer.createTransport = () => ({
  async sendMail(message) {
    mail.push(message);
    if (message.to === failedRecipient)
      throw new Error(message.text + message.to);
    return {};
  },
});
const bundle = await build({
  stdin: {
    contents: `
    export {default as auth} from './src/routes/auth';
    export {default as users} from './src/routes/users';
    export {logger} from './src/lib/logger';
  `,
    resolveDir: process.cwd(),
  },
  plugins: [
    {
      name: "isolated-db",
      setup(builder) {
        builder.onResolve({ filter: /^@workspace\/db$/ }, () => ({
          path: "db",
          namespace: "fixture",
        }));
        builder.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
          contents:
            "export * from '../../lib/db/src/schema'; export const db = globalThis.testDatabase;",
          resolveDir: process.cwd(),
        }));
      },
    },
  ],
  bundle: true,
  write: false,
  platform: "node",
  format: "cjs",
  external: ["express", "pino", "nodemailer", "drizzle-orm", "zod"],
});
globalThis.testDatabase = drizzle(pg);
const fixture = {};
// نستخدم منسّق السجل الحقيقي ونستبدل وجهة الكتابة بمصفوفة مؤقتة.
const logs = [];
const pino = require("pino");
const testRequire = (name) =>
  name === "pino"
    ? (options) => pino(options, { write: (line) => logs.push(line) })
    : require(name);
new Function("module", "require", bundle.outputFiles[0].text)(
  fixture,
  testRequire,
);
const { users, auth, logger } = fixture.exports;
delete globalThis.testDatabase;
// نهاية التجهيز المعزول

test("خصوصية الحساب والتحقق من البريد", async (t) => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.session = {};
    if (req.headers.testuser) req.userId = Number(req.headers.testuser);
    next();
  });
  app.use(auth, users);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.close();
    await pg.close();
  });
  await pg.exec(`
    CREATE TABLE users(id serial PRIMARY KEY, username text UNIQUE, display_name text, email text,
      gender text, country text, bio text, avatar_url text, is_admin boolean default false,
      is_main_admin boolean default false, is_mufti boolean default false, is_active boolean default true,
      password_hash text, password_salt text, created_at timestamptz default now());
    CREATE TABLE user_tokens(id serial PRIMARY KEY, user_id int, token_hash text, expires_at timestamptz,
      created_at timestamptz default now());
    CREATE TABLE email_changes(id serial PRIMARY KEY, user_id int, new_email text, code_hash varchar(64),
      expires_at timestamp, consumed_at timestamp, created_at timestamp default now());
    CREATE TABLE password_resets(id serial PRIMARY KEY, user_id int, code_hash text, expires_at timestamptz,
      consumed_at timestamptz, created_at timestamptz default now());
  `);
  const call = async (path, body, id = 1, method = body ? "POST" : "GET") => {
    const res = await fetch(
      `http://127.0.0.1:${server.address().port}${path}`,
      {
        method,
        headers: { "content-type": "application/json", testuser: String(id) },
        body: JSON.stringify(body),
      },
    );
    return { status: res.status, data: await res.json() };
  };
  const old = "owner@example.test",
    target = "next@example.test",
    password = randomUUID();
  const account = {
    username: "student",
    displayName: "Student",
    gender: "male",
    email: old,
    password,
  };
  const request = "/auth/email-change/request",
    confirm = "/auth/email-change/confirm";
  const change = { newEmail: target, currentPassword: password };
  const expireDelay = () =>
    pg.exec("UPDATE email_changes SET created_at=now()-interval '2 minutes'");
  const codes = () => ({
    code: mail.at(-2).text.match(/[0-9]{6}/)[0],
    newCode: mail.at(-1).text.match(/[0-9]{6}/)[0],
  });
  const ownEmail = async () => (await call("/auth/me")).data.user.email;

  // بداية اختبارات الفصل بين الحساب الحالي والبيانات العامة
  await t.test("التسجيل يحتفظ بالبريد الخاص ويمنع التكرار", async () => {
    const first = await call("/auth/register", account);
    assert.equal(first.status, 201);
    assert.equal(first.data.email, old);
    assert.equal(
      (await call("/auth/register", { ...account, username: "another" }))
        .status,
      409,
    );
    assert.equal(
      (
        await call("/auth/register", {
          ...account,
          username: "other",
          email: "other@example.test",
        })
      ).status,
      201,
    );
  });
  await t.test(
    "القائمة والملف العام خاليان من البريد وحقول كلمة المرور",
    async () => {
      const list = (await call("/users")).data;
      assert.equal(list.length, 2);
      for (const person of [
        ...list,
        (await call("/users/1", undefined, 2)).data,
      ]) {
        assert.ok(person.id);
        for (const field of ["email", "passwordHash", "passwordSalt"])
          assert.ok(!(field in person));
      }
      assert.equal(await ownEmail(), old);
    },
  );
  await t.test(
    "رفض تغيير البريد من الملف مع استمرار تحديث النبذة",
    async () => {
      assert.equal(
        (await call("/users/me", { email: target }, 1, "PATCH")).status,
        400,
      );
      assert.equal(
        (await call("/users/me", { bio: "student" }, 1, "PATCH")).data.bio,
        "student",
      );
      assert.equal(await ownEmail(), old);
    },
  );
  // نهاية اختبارات الملف وبداية اختبارات التحقق
  await t.test(
    "رفض الطلب دون تسجيل دخول أو بكلمة خاطئة أو عنوان محجوز",
    async () => {
      assert.equal((await call(request, change, 0)).status, 401);
      assert.equal(
        (await call(request, { ...change, currentPassword: "incorrect" }))
          .status,
        403,
      );
      assert.equal(
        (await call(request, { ...change, newEmail: "other@example.test" }))
          .status,
        409,
      );
      assert.equal(mail.length, 0);
    },
  );
  await t.test(
    "فشل التسليم يلغي الطلب ولا يطبع الرموز أو العناوين في السجل",
    async () => {
      const original = process.stdout.write;
      process.stdout.write = (chunk) => {
        logs.push(JSON.stringify({ output: String(chunk) }));
        return true;
      };
      try {
        failedRecipient = target;
        assert.equal((await call(request, change)).status, 503);
        const pair = codes();
        assert.equal((await call(confirm, pair)).status, 400);
        failedRecipient = old;
        const recovery = await call("/auth/forgot-password", { email: old });
        assert.deepEqual(
          recovery,
          await call("/auth/forgot-password", {
            email: "missing@example.test",
          }),
        );
        const unused = await pg.query(
          "SELECT id FROM password_resets WHERE consumed_at IS NULL",
        );
        assert.equal(unused.rows.length, 0);
        logger.info(
          {
            email: old,
            code: pair.code,
            data: { password },
            req: { body: change },
          },
          "redact-test",
        );
        const output = logs
          .map((line) => JSON.parse(line))
          .map(({ time, pid, hostname, ...record }) => JSON.stringify(record))
          .join("");
        assert.ok(output.includes("redact-test"));
        for (const secret of [
          old,
          target,
          password,
          ...Object.values(pair),
          mail.at(-1).text.match(/[0-9]{6}/)[0],
        ]) {
          assert.ok(!output.includes(secret));
        }
      } finally {
        process.stdout.write = original;
        failedRecipient = undefined;
      }
      assert.equal(await ownEmail(), old);
    },
  );
  await t.test("منع تكرار الإرسال خلال دقيقة", async () => {
    assert.equal((await call(request, change)).status, 429);
  });
  await t.test("رفض الرموز المنتهية", async () => {
    await expireDelay();
    assert.equal((await call(request, change)).status, 200);
    await pg.exec(
      "UPDATE email_changes SET expires_at=now()-interval '1 second'",
    );
    assert.equal((await call(confirm, codes())).status, 400);
  });
  await t.test("الرمزان مرتبطان بالحساب والطلب ولا يكفي رمز واحد", async () => {
    await expireDelay();
    const stale = codes();
    assert.equal((await call(request, change)).status, 200);
    assert.deepEqual(
      mail.slice(-2).map((m) => m.to),
      [old, target],
    );
    const pair = codes();
    assert.notEqual(pair.code, pair.newCode);
    assert.equal((await call(confirm, stale)).status, 400);
    assert.equal((await call(confirm, pair, 2)).status, 400);
    assert.equal((await call(confirm, { code: pair.code })).status, 400);
    assert.equal(
      (await call(confirm, { ...pair, newCode: pair.code })).status,
      400,
    );
    assert.equal(await ownEmail(), old);
  });
  await t.test("التأكيد ينجح مرة واحدة ويحفظ العنوان الجديد", async () => {
    const pair = codes();
    assert.equal((await call(confirm, pair)).status, 200);
    assert.equal((await call(confirm, pair)).status, 400);
    assert.equal(await ownEmail(), target);
  });
  // نهاية اختبارات التحقق
});
