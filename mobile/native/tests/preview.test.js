const { test } = require("node:test");
const assert = require("node:assert/strict");
process.env.EXPO_PUBLIC_TOLLAB_DEMO = "1";
const { client, turath } = require("../core");
const api = client("demo");
test("معاينة تراث معزولة، البحث والصفحات والحجب والاستعادة", async (t) => {
  t.mock.method(global, "fetch", () => assert.fail("network request"));
  const search = turath("القِراءة", "الحديث");
  assert.equal((await api(search)).count, 1);
  assert.equal((await api(turath("", "", true))).count, 0);
  assert.equal((await api("/turath/1")).toc.length, 2);
  assert.equal((await api("/turath/1/page/2")).printed, "2");
  await api("/turath/manage/1", { hidden: true }, "PUT");
  assert.equal((await api(search)).count, 0);
  assert.equal((await api(turath("", "", false, 0, true))).items[0].id, 1);
  await assert.rejects(api("/turath/1/page/2"));
  await assert.rejects(api("/turath/1"));
  await api("/turath/manage/1", { hidden: false }, "PUT");
  assert.equal((await api(search)).count, 1);
  assert.equal(global.fetch.mock.callCount(), 0);
});
test("تعليقات العرض التجريبي تطبق شرط الجنس", async () => {
  await assert.rejects(api("/posts/3/comments", { content: "test" }));
  await api("/posts/1/comments", { content: "test" });
  assert.equal((await api("/posts/1/comments")).at(-1).content, "test");
});
