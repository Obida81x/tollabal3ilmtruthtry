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
const { site, sharedRoute, inbox, catalog, storyList } = require("../core");
test("فتح روابط المشاركة دون توجيه غير موثوق", () => {
  for (const [suffix, name] of [
    ["home?story=", "القصص"],
    ["benefit/", "التعليقات"],
    ["library/turath/", "تفاصيل الكتاب"],
    ["sessions/", "تفاصيل المجلس"],
    ["tests/", "الاختبار"],
    ["profile/", "الملف"],
  ])
    assert.deepEqual(sharedRoute(site + "/" + suffix + "12"), { name, id: 12 });
  for (const bad of [
    site + ".example.org/benefit/1",
    site + "/benefit/-2",
    site + "/benefit/2?x=1",
    site + "/home?story=0",
    site + "/profile/9007199254740993",
    "x" + site + "/library/1",
  ])
    assert.equal(sharedRoute(bad), null);
});
test("تنقية القصص وترتيبها دون تغيير بيانات الاستجابة", () => {
  const groups = [
    {
      user: { id: 1 },
      stories: [
        { id: 3, expiresAt: "2031-02-01" },
        { id: 2, expiresAt: "2031-01-01" },
        { id: 1, expiresAt: "2030-01-01" },
      ],
    },
    { user: { id: 2 }, stories: [{ id: 4, expiresAt: "2031-01-01" }] },
  ];
  assert.deepEqual(
    storyList(groups, [{ id: 2 }], Date.parse("2030-01-01")).map((x) => x.id),
    [2, 3],
  );
  assert.equal(groups[0].stories[0].id, 3);
});
test("الصندوق يوحد البحث ويحافظ على فرق هوية الحلقة والشخص", () => {
  const groups = [
      { id: 1, name: "فقه" },
      { id: 2, name: "حديث", pinned: true },
    ],
    users = [
      { id: 1, username: "Ali" },
      { id: 2, username: "blocked" },
    ];
  assert.deepEqual(
    inbox(groups, users, "", [{ id: 2 }]).map((x) => [x.id, x.group]),
    [
      [2, true],
      [1, true],
      [1, false],
    ],
  );
  assert.equal(inbox(groups, users, " ALI ")[0].id, 1);
  assert.equal(inbox(groups, users, "فقه")[0].group, true);
});
test("الجمع بين البحث وتصنيف الكتاب ونوع المجلس", () => {
  const rows = [
    { title: "كتاب", category: "فقه", kind: "live" },
    { title: "كتاب", category: "حديث", kind: "recorded" },
  ];
  assert.deepEqual(catalog(rows, true, "كتاب", "حديث"), [rows[1]]);
  assert.deepEqual(catalog(rows, false, "", "live"), [rows[0]]);
  assert.deepEqual(catalog(rows, false, "غائب", "live"), []);
});
test("النسخة التجريبية معزولة عن الشبكة والحسابات الحقيقية", async (t) => {
  const saved = process.env.EXPO_PUBLIC_TOLLAB_DEMO;
  const file = require.resolve("../core");
  t.mock.method(global, "fetch", async () => {
    assert.fail("Unexpected network access");
  });
  try {
    process.env.EXPO_PUBLIC_TOLLAB_DEMO = "1";
    delete require.cache[file];
    const demo = require("../core");
    assert.equal(demo.site, "https://preview.invalid");
    const call = demo.client("sample");
    const before = await call("/posts");
    await call("/posts", { content: "نص تجريبي" });
    assert.equal((await call("/posts")).length, before.length + 1);
    await call("/direct/2", { content: "رسالة اختبار" });
    assert.equal(
      (await call("/direct/2")).messages.at(-1).content,
      "رسالة اختبار",
    );
    assert.equal((await call("/tests/1/attempt", { answers: [0] })).score, 1);
    await assert.rejects(call("/admin/users/2/active", { value: false }));
    assert.equal(global.fetch.mock.callCount(), 0);
  } finally {
    delete require.cache[file];
    if (saved === undefined) delete process.env.EXPO_PUBLIC_TOLLAB_DEMO;
    else process.env.EXPO_PUBLIC_TOLLAB_DEMO = saved;
  }
});
