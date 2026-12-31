const { test } = require("node:test");
const assert = require("node:assert/strict");
const { matches, turath, canReply } = require("../core");
test("التعليق للجنس المطابق فقط ويمنع عند نقص البيانات", () => {
  for (const gender of ["male", "female"]) {
    assert.equal(canReply({gender}, {gender}), true);
    assert.equal(canReply({gender}, {}), false);
    assert.equal(canReply({gender}, {gender:gender==="male"?"female":"male"}), false);
  }
  assert.equal(canReply({}, {}), false);
});
test("بحث متعدد الكلمات دون تغيير النص وبلا اشتراط التشكيل", () => {
  assert.ok(matches("القران ابن", "تَفْسِير القُرآن", "ابن كثير"));
  assert.ok(matches("HADITH", "Hadith"));
  assert.ok(!matches("فقه", "حديث"));
});
test("يفتح تراث فقط ويشفّر اسم الكتاب كمعامل واحد", () => {
  const title = "الأدب & الفقه #1";
  assert.equal(turath("  "), "https://turath.io/");
  const link = new URL(turath(title));
  assert.equal(link.origin, "https://turath.io");
  assert.equal(link.pathname, "/search");
  assert.deepEqual([...link.searchParams], [["q", title]]);
});
