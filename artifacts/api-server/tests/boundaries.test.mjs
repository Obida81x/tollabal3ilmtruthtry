// بداية اختبارات محلية فقط. شغّل من مجلد الخادم بالأمر التالي
// node --import tsx --test tests/boundaries.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createRequire } from "node:module";
import express from "express";
import { databaseConfig } from "../../../lib/db/src/connection.ts";
import { originPolicy } from "../src/lib/origins.ts";
import { inspectMedia, maxBytes } from "../src/lib/media.ts";
import { serializeFatwa } from "../src/lib/serializers.ts";
import { healthCheck } from "../src/routes/health-check-snippet.ts";
import storage from "../src/routes/storage.ts";

const { Client } = createRequire(
  new URL("../../../lib/db/package.json", import.meta.url),
)("pg");
const origin = "https://tollabal3ilmtruthtry-api-server.vercel.app";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAACXBIWXMAAAABAAAAAQBPJcTWAAAAJ0lEQVR4nO3NsQkAAAjAsP5/tHiFgxDInmqOCQQCgUAgEAgEgifBAvzU+C6g3Kb1AAAAAElFTkSuQmCC",
  "base64",
);

// نقرأ الإعداد النهائي للمكتبة من دون فتح اتصال.
test("التحقق من شهادة قاعدة البيانات إلزامي خارج التطوير المحلي", () => {
  for (const mode of ["disable", "require", "no-verify", "verify-full"]) {
    const cfg = databaseConfig(
      "postgresql://member@db.example.test/forum?sslmode=" +
        mode +
        "&ssl=false&channel_binding=require",
      "production",
    );
    const client = new Client(cfg);
    assert.equal(client.connectionParameters.ssl.rejectUnauthorized, true);
    assert.equal(client.connectionParameters.host, "db.example.test");
    assert.equal(
      new URL(cfg.connectionString).searchParams.get("channel_binding"),
      "require",
    );
  }
  const local = "postgres://localhost/forum?sslmode=disable";
  assert.equal(databaseConfig(local, "development").ssl, false);
  assert.equal(
    databaseConfig(local, "production").ssl.rejectUnauthorized,
    true,
  );
  assert.throws(
    () => databaseConfig("not-a-url"),
    /Invalid database configuration/,
  );
});

test("الفتوى المجهولة لا تحمل اسم السائل أو رقمه في الرد", () => {
  const q = { userId: 123, isAnonymous: true, questionText: "سؤال", id: 5 };
  const out = serializeFatwa(q, "اسم");
  assert.equal(out.userId, null);
  assert.equal(out.askerName, null);
  assert.equal(q.userId, 123);
  assert.equal(serializeFatwa({ ...q, isAnonymous: false }, "اسم").userId, 123);
});

test("رفض المصادر العامة وغير المشفرة في إعدادات الإنتاج", () => {
  for (const item of [
    "*",
    "https://*.example.test",
    "http://example.test",
    "https://example.test/path",
  ]) {
    assert.throws(() => originPolicy(item, "production"));
  }
});

test("رفض المحتوى الفارغ أو الكبير أو غير المتطابق", async () => {
  assert.equal(await inspectMedia(Buffer.alloc(0), "image/png"), null);
  assert.equal(
    await inspectMedia(Buffer.alloc(maxBytes + 1), "image/png"),
    null,
  );
  assert.equal(await inspectMedia(png, "video/mp4"), null);
  assert.equal(
    await inspectMedia(Buffer.from("not an image"), "image/png"),
    null,
  );
  assert.equal((await inspectMedia(png, "image/png")).kind, "image");
});

// بداية فحص مسارات HTTP باستخدام عنوان محلي ومزود تخزين وهمي.
test("سياسة المصادر والفحص والوسائط", async (t) => {
  const app = express();
  app.use(originPolicy("https://extra.example.test/", "production"));
  app.get("/healthz", healthCheck());
  app.get(
    "/db",
    healthCheck(async () => {
      throw new Error("internal test detail");
    }),
  );
  app.use((req, _res, next) => {
    if (req.headers.testuser) req.userId = 1;
    next();
  });
  app.use(storage);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const localFetch = globalThis.fetch;
  const uploads = [];
  const previous = process.env.CLOUDINARY_URL;
  process.env.CLOUDINARY_URL = "cloudinary://test:fixture@local";
  let providerURL =
    "https://res.cloudinary.com/local/image/upload/v1/photo.png";
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "https://api.cloudinary.com/v1_1/local/image/upload");
    uploads.push(options.body.get("file"));
    return Response.json({ secure_url: providerURL });
  };
  t.after(() => {
    globalThis.fetch = localFetch;
    if (previous === undefined) delete process.env.CLOUDINARY_URL;
    else process.env.CLOUDINARY_URL = previous;
    server.close();
  });
  await t.test("الواجهة الأصلية ونطاق إضافي محدد وطلبات الجوال", async () => {
    for (const allowed of [origin, "https://tollabal3ilmcommunity.vercel.app", "https://extra.example.test"]) {
      const result = await localFetch(base + "/healthz", {
        headers: { origin: allowed },
      });
      assert.equal(result.status, 200);
      assert.equal(result.headers.get("access-control-allow-origin"), allowed);
      assert.equal(
        result.headers.get("access-control-allow-credentials"),
        "true",
      );
    }
    assert.equal((await localFetch(base + "/healthz")).status, 200);
  });
  await t.test("فحص الطلب المسبق وحظر النطاقات غير المعتمدة", async () => {
    const response = await localFetch(base + "/healthz", {
      method: "OPTIONS",
      headers: { origin, "access-control-request-method": "POST" },
    });
    assert.equal(response.status, 204);
    for (const denied of [
      "null",
      origin + ".example.test",
      "https://tollabal3ilmcommunity.vercel.app.example.test",
      "http://localhost:5173",
    ]) {
      const result = await localFetch(base + "/healthz", {
        headers: { origin: denied },
      });
      assert.equal(result.status, 403);
      assert.equal(result.headers.get("access-control-allow-origin"), null);
    }
  });
  await t.test("عدم إرجاع تفاصيل عطل قاعدة البيانات", async () => {
    const result = await localFetch(base + "/db");
    assert.equal(result.status, 503);
    assert.deepEqual(await result.json(), { status: "error" });
  });
  function upload(type, enabled = true, count = 1) {
    const body = new FormData();
    for (let i = 0; i < count; i++)
      body.append("file", new Blob([png], { type }), "private-original.png");
    return localFetch(base + "/storage/uploads", {
      method: "POST",
      body,
      headers: enabled ? { testuser: "1" } : {},
    });
  }
  await t.test(
    "رفض طلب الزائر والملف غير المطابق والملفات المتعددة قبل التخزين",
    async () => {
      assert.equal((await upload("image/png", false)).status, 401);
      assert.equal((await upload("audio/mp4")).status, 415);
      assert.equal((await upload("image/png", true, 2)).status, 400);
      assert.equal(uploads.length, 0);
    },
  );
  await t.test("استبدال اسم الملف والتحقق من رابط التخزين", async () => {
    const response = await upload("image/png");
    assert.equal(response.status, 201);
    assert.equal((await response.json()).url, providerURL);
    assert.equal(uploads.length, 1);
    assert.notEqual(uploads[0].name, "private-original.png");
    assert.equal(uploads[0].size, png.length);
    providerURL = "https://other.example.test/photo.png";
    assert.equal((await upload("image/png")).status, 502);
  });
});
// نهاية الاختبارات المحلية
