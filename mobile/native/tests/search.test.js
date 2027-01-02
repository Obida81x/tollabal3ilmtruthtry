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
test("يبقى البحث داخل المنصة ويشفّر المعاملات", () => {
  const title = "الأدب & الفقه #1";
  const link = new URL(turath(title,"فقه",true,20),"https://example.org");
  assert.equal(link.origin, "https://example.org");
  assert.equal(link.pathname, "/turath");
  assert.deepEqual([...link.searchParams], [["q", title],["cat","فقه"],["pdf","1"],["offset","20"]]);
});
