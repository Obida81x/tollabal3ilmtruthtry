import test from "node:test";
import assert from "node:assert/strict";
import { createPushCheck } from "../src/lib/push-check.ts";
const access = async () => ({ project: "test", access: "dummy" });
test("يفحص الصلاحية مرة واحدة بلا إرسال أو استخدام جهاز حقيقي", async () => {
  let calls = 0;
  const check = createPushCheck(access, async (url, opts) => {
    calls++;
    assert.equal(
      url,
      "https://fcm.googleapis.com/v1/projects/test/messages:send",
    );
    const data = JSON.parse(opts.body);
    assert.equal(data.validate_only, true);
    assert.equal(data.message.token, undefined);
    assert.equal(data.message.topic, "tollab-readiness");
    assert.equal(opts.redirect, "error");
    return new Response("{}");
  });
  await Promise.all([check(), check()]);
  await check();
  assert.equal(calls, 1);
});
test("يرفض غياب ملف الإعداد ورفض التوثيق", async () => {
  await assert.rejects(
    createPushCheck(
      async () => null,
      () => assert.fail(),
    )(),
    /not configured/,
  );
  await assert.rejects(
    createPushCheck(
      access,
      async () => new Response("denied", { status: 403 }),
    )(),
    /validation failed/,
  );
});
