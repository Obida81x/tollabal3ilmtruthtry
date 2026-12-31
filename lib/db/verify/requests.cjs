const mysql = require("mysql2/promise"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
async function test() {
  const url = new URL(process.env.MYSQL_DATABASE_URL);
  assert(
    process.env.NODE_ENV === "test" &&
      process.env.MYSQL_SMOKE_DIR &&
      url.hostname === "127.0.0.1" &&
      /^\/tollab_test_[a-f0-9]{16}$/.test(url.pathname),
  );
  const db = await mysql.createConnection({
    host: "127.0.0.1",
    port: Number(url.port),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    ...(process.env.MYSQL_LOCAL_PUBLIC_KEY
      ? {
          serverPublicKey: fs.readFileSync(
            process.env.MYSQL_LOCAL_PUBLIC_KEY,
            "utf8",
          ),
        }
      : {}),
  });
  let hits = 0;
  const call = async (
    path,
    user,
    data,
    expected,
    method = data ? "POST" : "GET",
  ) => {
    const r = await fetch(
      "http://127.0.0.1:" + process.env.PORT + "/api" + path,
      {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(typeof user === "string"
            ? { cookie: user }
            : user?.token
              ? { authorization: "Bearer " + user.token }
              : {}),
        },
        body: JSON.stringify(data),
      },
    );
    const raw = await r.text();
    let v;
    try {
      v = JSON.parse(raw);
    } catch {
      v = raw;
    }
    if (expected ? r.status !== expected : !r.ok) {
      console.log("FAIL", method, path, r.status);
      process.exitCode = 1;
    } else hits++;
    if (path === "/auth/register" && r.ok)
      v.cookie = r.headers.get("set-cookie").split(";")[0];
    return v;
  };
  try {
    const pw = "A-Testing-Only-987";
    const reg = async (username, gender = "male") => {
      const email = username + "@example.invalid";
      const { challenge } = await call("/auth/register/code", null, { email });
      return call(
        "/auth/register",
        null,
        {
          username,
          gender,
          displayName: "عضو " + username,
          password: pw,
          email,
          challenge,
          code: fs.readFileSync(
            process.env.MYSQL_SMOKE_DIR + "/mailtest",
            "utf8",
          ),
        },
        201,
      );
    };
    const a = await reg("one"),
      b = await reg("two"),
      c = await reg("three", "female");
    assert(a.id && b.id && c.id);
    await db.query(
      "UPDATE users SET is_admin=1,is_main_admin=1,is_mufti=1 WHERE id=?",
      [a.id],
    );
    assert.equal((await call("/auth/me", a.cookie)).user.id, a.id);
    assert.equal((await call("/auth/me", b)).user.id, b.id);
    await call("/auth/login", null, { username: "one", password: pw });
    for (const p of [
      "healthz",
      "healthz/db",
      "healthz/comments",
      "healthz/tables",
      "healthz/social",
      "healthz/devices",
      "healthz/launch",
      "availability",
      "app/stores",
      "management/stores",
      "admin/users",
      "users?q=one",
      "management/gender",
      "admin-applications",
      "books",
      "fatawa",
      "fatawa/public",
      "meetings",
      "meetings/upcoming",
      "chat/groups",
      "posts",
      "stories",
      "dashboard/summary",
      "direct",
      "hub",
      "hub/mobile",
      "hub/admin",
      "tests",
      "tests/leaderboard",
    ])
      await call("/" + p, a);
    await call(
      "/availability",
      a,
      { maintenance: false, closed: false },
      200,
      "PUT",
    );
    await call("/visit", a, {});
    const post = await call("/posts", a, {
      content: "قراءة في آداب العِلْم 📚",
    });
    const second = await call("/posts", c, { content: "سؤال في التفسير" });
    await call(
      "/posts/" + second.id + "/comments",
      a,
      { content: "تعليق" },
      403,
    );
    await call("/posts/" + post.id + "/comments", c, { content: "تعليق" }, 403);
    const comment = await call(
      "/posts/" + post.id + "/comments",
      b,
      { content: "تعليق" },
      201,
    );
    await call("/posts/" + post.id + "/comments", a);
    await call("/posts/" + post.id + "/like", b, {});
    await call("/hub/save", b, { id: post.id, on: true });
    await call("/posts?saved=1", b);
    await call("/profile/posts?q=العلم", a);
    const found = await call("/posts?q=اداب+العلم", b);
    assert.equal(found.length, 1);
    await call("/direct/" + a.id, b, { content: "رسالة" });
    await call("/direct/" + a.id, b);
    await call("/direct", a);
    const group = await call("/chat/groups", a, {
      name: "مجلس تجريبي",
      gender: "male",
    });
    await call("/chat/groups/" + group.id + "/messages", b, {
      content: "رسالة تجريبية",
    });
    await call("/chat/groups/" + group.id + "/messages", a);
    await call("/chat/groups/" + group.id + "/pin", a, { pin: true });
    await call("/chat/groups", a);
    const h = await call("/hub", a);
    await call("/hub/seen", a, { stamp: h.stamp });
    await call("/hub/mobile", a);
    await call("/hub/block", a, { id: b.id, on: true });
    await call("/hub/block", a, { id: b.id, on: false });
    await call("/hub/admin/badge", a, { id: b.id, badge: "scholar" });
    await call("/hub/case", a, {
      kind: "comment",
      target: comment.id,
      reason: "تعليق تجريبي للمراجعة",
    });
    const cases = await call("/hub/admin", a);
    if (cases.cases?.length) {
      const id = cases.cases[0].id;
      await call("/hub/admin/comment", a, { id, hidden: true });
      await call("/hub/admin/comment", a, { id, hidden: false });
      await call("/hub/admin/review", a, { id, decision: "resolve" });
    }
    const story = await call("/stories", b, { content: "قصة تجريبية" });
    await call("/stories/" + story.id + "/views", a, {});
    await call("/stories/" + story.id + "/views", b);
    await call("/stories", a);
    const quiz = await call("/tests", a, {
      title: "اختبار",
      level: "beginner",
      subject: "fiqh",
      questions: [
        { prompt: "اختر الأول", options: ["نعم", "لا"], correctIndex: 0 },
      ],
    });
    await call("/tests/" + quiz.id, a);
    await call("/tests/" + quiz.id + "/attempt", a, { answers: [0] });
    await call("/tests/leaderboard", a);
    await call("/dashboard/summary", a);
    await call("/users?q=عضو", a);
    await call("/profile/gender-request", b, {
      gender: "female",
      reason: "طلب تجريبي لتعديل بيانات الملف",
    });
    const rows = await call("/management/gender", a);
    if (rows.length)
      await call("/management/gender", a, {
        id: b.id,
        request: rows[0].request,
        approve: false,
      });
    assert.equal((await call("/turath?q=تجريبي", a)).count, 1);
    await call("/turath/manage/hidden", b, undefined, 403);
    await call("/turath/manage/2348", b, { hidden: true }, 403, "PUT");
    for (const hidden of [false, true, false]) {
      await call("/turath/manage/2348", a, { hidden }, 200, "PUT");
      assert.equal(
        (await call("/turath/manage/hidden", a)).count,
        hidden ? 1 : 0,
      );
      assert.equal((await call("/turath?q=تجريبي", b)).count, hidden ? 0 : 1);
      for (const suffix of ["", "/page/1", "/pdf/1"])
        await call("/turath/2348" + suffix, b, undefined, hidden ? 404 : 200);
    }
    await call("/users/me", b, { displayName: "مستخدم تجريبي" }, 200, "PATCH");
    const meeting = await call("/meetings", a, {
      title: "مجلس تجريبي",
      scholar: "اختبار",
      liveUrl: "https://meet.google.com/abc-defg-hij",
      scheduledFor: new Date(Date.now() + 3600000).toISOString(),
    });
    await call("/meetings/" + meeting.id, b);
    await call(
      "/admin/meetings/" + meeting.id,
      a,
      { title: "مجلس ثان" },
      200,
      "PATCH",
    );
    const book = await call("/admin/books", a, {
      title: "كتب",
      author: "مؤلف",
      category: "فقه",
      language: "العربية",
      fileUrl: "https://example.invalid/test.pdf",
    });
    await call(
      "/admin/books/" + book.id,
      a,
      { title: "تعديل الكتاب" },
      200,
      "PATCH",
    );
    await call("/admin/muftis", a, { userId: b.id });
    const fatwa = await call("/fatawa", c, {
      questionText: "هذا سؤال تجريبي لاختبار النظام",
      category: "عام",
      isAnonymous: true,
    });
    const answered = await call("/fatawa/" + fatwa.id + "/answer", a, {
      answerText: "جواب تجريبي",
    });
    await call("/fatawa/" + fatwa.id + "/publish", c, {
      answeredAt: answered.answeredAt,
      consent: true,
    });
    await call("/fatawa/public", b);
    const request = await call("/admin-applications", c, {
      fullName: "مستخدم تجريبي",
      age: 25,
      contactEmail: "test@example.invalid",
      reasons: "تجربة للمراجعة فقط",
    });
    await call(
      "/admin-applications/" + request.id,
      a,
      { status: "rejected" },
      200,
      "PATCH",
    );
    await call("/admin/users/" + c.id + "/admin", a, { value: true });
    await call("/admin/users/" + c.id + "/active", a, { value: false });
    await call("/hub", c, undefined, 401);
    for (let i = 0; i < 6; i++)
      await call(
        "/auth/login",
        null,
        { username: "limit_test", password: pw },
        i < 5 ? 401 : 429,
      );
    await call("/auth/logout-all", a, {});
    assert.equal((await call("/auth/me", a)).user, null);
    console.log("Passed", hits);
  } finally {
    await db.end();
  }
}
test().catch((e) => {
  console.log("Error", e.message);
  process.exitCode = 1;
});
