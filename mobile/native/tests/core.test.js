const { test } = require("node:test");
const assert = require("node:assert/strict");
const { client, api, mediaSource, attachment, attempt } = require("../core");
test("يستخدم الرمز ولا يعتمد على جلسة الويب", async (t) => {
  t.mock.method(global, "fetch", async (url, o) => {
    assert.equal(url, api + "/posts/3/comments");
    assert.equal(o.headers.Authorization, "Bearer local-test");
    assert.equal(o.credentials, "omit");
    assert.equal(o.method, "POST");
    assert.deepEqual(JSON.parse(o.body), { content: "سلام" });
    return new Response("", { status: 201 });
  });
  await client("local-test")("/posts/3/comments", { content: "سلام" });
});
test("حظر تمرير عنوان خارجي للعميل", async () => {
  for (const path of ["https://example.net", "//example.net", "/../index"])
    await assert.rejects(client("x")(path));
});
test("إلغاء جلسة واحدة عند انتهاء صلاحيتها", async (t) => {
  t.mock.method(global, "fetch", async () => new Response("", { status: 401 }));
  let expired;
  await assert.rejects(client("old", (k) => (expired = k))("/auth/me"));
  assert.equal(expired, "old");
});
test("عزل الوسائط الخاصة عن العامة", () => {
  assert.deepEqual(
    mediaSource({ imageUrl: "https://example.org/image" }, "secret"),
    { uri: "https://example.org/image" },
  );
  assert.equal(mediaSource({ assetId: "../external" }, "secret"), undefined);
  assert.equal(
    mediaSource({ assetId: "abc-1" }, "secret").headers.Authorization,
    "Bearer secret",
  );
  assert.deepEqual(attachment({ id: "1", url: "private" }, true), {
    assetId: "1",
  });
  assert.deepEqual(attachment({ url: "url", kind: "audio" }, false), {
    audioUrl: "url",
  });
});
test("ترتيب الإجابات حسب السؤال لا رقم المفتاح", () => {
  const q = [
    { id: 9, options: [1, 2] },
    { id: 1, options: [1, 2] },
  ];
  assert.deepEqual(attempt(q, { 1: 1, 9: 0 }), { answers: [0, 1] });
  assert.throws(() => attempt(q, { 9: 0 }));
  assert.throws(() => attempt(q, { 9: 0, 1: 2 }));
});
test("إبقاء حدود multipart للنظام", async (t) => {
  const data = new FormData();
  t.mock.method(global, "fetch", async (url, o) => {
    assert.equal(o.body, data);
    assert.ok(!o.headers["Content-Type"]);
    return new Response(null, { status: 204 });
  });
  await client("x")("/room-media", data);
});
