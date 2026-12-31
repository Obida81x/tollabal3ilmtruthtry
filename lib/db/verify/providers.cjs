if (!require("node:worker_threads").isMainThread) return;
// تُحمّل هذه الوحدة في عملية الاختبار المحلية فقط.
const fs = require("node:fs");
if (process.env.NODE_ENV !== "test" || !process.env.MYSQL_SMOKE_DIR)
  throw Error("Test process required");
const dir = process.env.MYSQL_SMOKE_DIR;
process.env.EMAIL_PROVIDER = "resend";
process.env.RESEND_API_KEY = "synthetic";
process.env.RESEND_FROM = "test@example.invalid";
const { DatabaseSync } = require("node:sqlite");
const snapshot = dir + "/books.db";
const fixture = new DatabaseSync(snapshot);
for (const name of ["books", "cats", "authors"])
  fixture.exec("CREATE TABLE " + name + "(id INTEGER, json TEXT)");
fixture
  .prepare("INSERT INTO books VALUES(?,?)")
  .run(
    2348,
    JSON.stringify({
      name: "كتاب تجريبي",
      page_count: 2,
      has_pdf: true,
      author_id: 1,
      cat_id: 1,
    }),
  );
fixture.exec(
  `INSERT INTO cats VALUES(1,'{"name":"الحديث"}'); INSERT INTO authors VALUES(1,'{"name":"المؤلف"}')`,
);
fixture.close();
global.fetch = async (url, options) => {
  if (url === "https://api.resend.com/emails") {
    const data = JSON.parse(options.body);
    if (!data.to[0].endsWith("@example.invalid"))
      throw Error("Unexpected recipient");
    const pin = data.text.match(/\d{6}/)?.[0];
    if (pin) fs.writeFileSync(dir + "/mailtest", pin, { mode: 0o600 });
    return Response.json({ id: "preview" });
  }
  if (url === "https://files.turath.io/data-v4.sqlite")
    return new Response(fs.readFileSync(snapshot));
  if (url.startsWith("https://api.turath.io/book?"))
    return Response.json({
      meta: { id: 2348, pdf_links: { files: ["test.pdf"] } },
      indexes: { headings: [{ page: 1, title: "المقدمة" }] },
    });
  if (url.startsWith("https://api.turath.io/page?"))
    return Response.json({ text: "صفحة اختبار" });
  if (url === "https://files.turath.io/pdf/test.pdf")
    return new Response("%PDF-test", {
      headers: { "Content-Type": "application/pdf" },
    });
  throw Error("No external requests");
};
