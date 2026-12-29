// بداية تجهيز الاختبار المعزول. شغّل من artifacts/api-server بعد تثبيت حزم المشروع.
// npm install --prefix .test-tools --ignore-scripts @electric-sql/pglite@0.3.14
// NODE_PATH=.test-tools/node_modules node --test tests/privacy.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { build } from "esbuild";
import express from "express";
import session from "express-session";
import { readFile } from "node:fs/promises";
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
// إبقاء الاختبار على الناقل الوهمي مهما كانت إعدادات الاستضافة.
process.env.EMAIL_PROVIDER = "gmail";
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
    export {notifyDevices} from "./src/lib/push";
    export {default as quizzes} from './src/routes/tests';
    export {default as google} from './src/routes/google';
    export {default as stories} from './src/routes/stories';
    export {seal,unseal,allowedAsset} from './src/lib/room-assets';
    export {default as launch} from './src/routes/launch';
    export {default as direct} from './src/routes/direct';
    export {default as posts} from './src/routes/posts';
    export {default as chat} from './src/routes/chat';
    export {default as questions} from './src/routes/fatawa';
    export {default as community} from './src/routes/community';
    export {default as auth} from './src/routes/auth';
    export {default as users} from './src/routes/users';
    export {default as admin} from './src/routes/admin';
    export {default as applications} from './src/routes/admin-applications';
    export {identify} from './src/lib/sessions';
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
  external: ["google-auth-library","express", "pino", "nodemailer", "drizzle-orm", "zod"],
});
globalThis.testDatabase = drizzle(pg);
const fixture = {};
// نستخدم منسّق السجل الحقيقي ونستبدل وجهة الكتابة بمصفوفة مؤقتة.
const logs = [];
const pino = require("pino");
let googleIdentity={email:'enrollment-test@gmail.com',sub:'demo',email_verified:true};
const fakeGoogle={GoogleAuth:class {async getAccessToken(){return "test"}},OAuth2Client:class {
 generateAuthUrl({state}){return "https://example.test/?state="+state}
 async getToken(){return {tokens:{id_token:'mock'}}}
 async verifyIdToken(){return {getPayload:()=>googleIdentity}}
}}
const testRequire = (name) =>
  name==="google-auth-library"?fakeGoogle:name === "pino"
    ? (options) => pino(options, { write: (line) => logs.push(line) })
    : require(name);
new Function("module", "require", bundle.outputFiles[0].text)(
  fixture,
  testRequire,
);
const { users, auth, admin, applications, identify, logger } = fixture.exports;
delete globalThis.testDatabase;
// نهاية التجهيز المعزول

test("خصوصية الحساب والتحقق من البريد", async (t) => {
  const app = express();
  app.use(express.json());
  app.use(
    session({
      secret: process.env.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      store: new session.MemoryStore(),
    }),
  );
  app.use(identify);
  // الاختبارات القديمة تحدد المستخدم مباشرة. اختبارات الجلسات أدناه لا ترسل هذا الحقل.
  app.use((req, _res, next) => {
    if (req.headers.testuser) req.userId = Number(req.headers.testuser);
    next();
  });
  app.use(fixture.exports.launch,fixture.exports.quizzes,fixture.exports.google,fixture.exports.stories,fixture.exports.direct,fixture.exports.posts,fixture.exports.chat,fixture.exports.questions,fixture.exports.community,auth, users, admin, applications);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.close();
    await pg.close();
  });
  await pg.exec(`
    CREATE TABLE fatawa(id serial primary key,user_id int,mufti_id int,question_text text,category text,is_anonymous boolean,answer_text text,answer_audio_url text,status text,created_at timestamptz default now(),answered_at timestamptz);
    CREATE TABLE settings(id serial primary key,key text unique,value text,updated_at timestamp default now());
    CREATE TABLE users(id serial PRIMARY KEY, username text UNIQUE, display_name text, email text,
      gender text, country text, bio text, avatar_url text, is_admin boolean default false,
      is_main_admin boolean default false, is_mufti boolean default false, is_active boolean default true,
      password_hash text, password_salt text, created_at timestamptz default now());
    CREATE TABLE admin_applications(id serial PRIMARY KEY, user_id int, full_name text, age int,
      contact_email text, notes text, reasons text, status text default 'pending', reviewed_by_id int,
      reviewed_at timestamp, created_at timestamp default now());
    CREATE TABLE user_tokens(id serial PRIMARY KEY, user_id int, token_hash text, expires_at timestamptz,
      created_at timestamptz default now());
    CREATE TABLE email_changes(id serial PRIMARY KEY, user_id int, new_email text, code_hash varchar(64),
      expires_at timestamp, consumed_at timestamp, created_at timestamp default now());
    CREATE TABLE password_resets(id serial PRIMARY KEY, user_id int, code_hash text, expires_at timestamptz,
      consumed_at timestamptz, created_at timestamptz default now());
  `);
  const dm=await readFile("../../lib/db/migrations/direct-messages.sql","utf8");
  await pg.exec(dm);
  await pg.exec(dm);
  await pg.exec(`
    CREATE TABLE posts(id serial primary key,user_id int,content text,image_url text,video_url text,audio_url text,created_at timestamptz default now());
    CREATE TABLE post_likes(id serial primary key,post_id int,user_id int,created_at timestamptz default now());
    CREATE TABLE chat_groups(id serial primary key,name text,gender text,description text,cover_image_url text,created_at timestamptz default now());
    CREATE TABLE chat_messages(id serial primary key,group_id int,user_id int,content text,audio_url text,created_at timestamptz default now());
  `);
  const commentsMigration = await readFile("../../lib/db/migrations/post-comments.sql","utf8");
  await pg.exec(commentsMigration);
  const launchSQL=await readFile("../../lib/db/migrations/launch.sql","utf8");
  await pg.exec("CREATE TABLE meetings (id serial PRIMARY KEY, title text, kind text,scheduled_for timestamptz,created_at timestamptz DEFAULT now())");
  await pg.exec(launchSQL);
  await pg.exec(await readFile("../../lib/db/migrations/mobile-push.sql","utf8"));
  await pg.exec("CREATE TABLE stories(id serial primary key,user_id int,content text,image_url text,video_url text,created_at timestamptz default now(),expires_at timestamptz)");
  const social=await readFile("../../lib/db/migrations/social.sql","utf8");
  await pg.exec(social);
  const quiz=await readFile("../../lib/db/migrations/quizzes.sql","utf8")
  // نحاكي نسخة قديمة ينقصها عمود المادة مع الحفاظ على الاختبارات السابقة.
  await pg.exec(`CREATE TABLE tests(id serial PRIMARY KEY,title varchar(200) NOT NULL,level varchar(24) NOT NULL);
    INSERT INTO tests(title,level) VALUES ('قديم','beginner')`)
  await pg.exec(quiz);await pg.exec(quiz)
  assert.equal((await pg.query("SELECT subject FROM tests WHERE title='قديم'")).rows[0].subject,"aqeedah")

  const migration = await readFile(
    "../../lib/db/migrations/account-security.sql",
    "utf8",
  );
  await pg.exec(migration);
  await pg.exec(migration);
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

  async function enroll(email){
    const response=await call("/auth/register/code",{email});
    assert.equal(response.status,200);
    return {challenge:response.data.challenge,code:mail.pop().text.match(/[0-9]{6}/)[0]};
  }
  // بداية اختبارات الفصل بين الحساب الحالي والبيانات العامة
  await t.test("التسجيل يحتفظ بالبريد الخاص ويمنع التكرار", async () => {
    assert.equal((await call("/auth/register",account)).status,400);
    const proof=await enroll(old);
    assert.equal((await call("/auth/register",{...account,...proof,code:"000000"})).status,400);
    assert.equal((await call("/auth/register",{...account,...proof,email:"fake@example.test"})).status,400);
    const first = await call("/auth/register", {...account,...proof});
    assert.equal(first.status, 201);
    assert.equal(first.data.email, old);
    assert.equal(
      (await call("/auth/register", { ...account, username: "another",...proof }))
        .status,
      400,
    );
    assert.equal(
      (
        await call("/auth/register", {
          ...account,
          username: "other", ...await enroll("other@example.test"),
          email: "other@example.test",
        })
      ).status,
      201,
    );
  });
  await t.test(
    "القائمة والملف العام خاليان من البريد وحقول كلمة المرور",
    async () => {
      assert.deepEqual((await call("/users")).data,[])
      const list = (await call("/users?q=Student")).data;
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
    assert.notEqual(mail.at(-1).subject,mail.at(-2).subject);
    const arabic=pair.code.replace(/[0-9]/g,n=>String.fromCharCode(1632+Number(n)));
    assert.equal((await call(confirm, {...pair,code:arabic})).status, 200);
    assert.equal((await call(confirm, pair)).status, 400);
    assert.equal(await ownEmail(), target);
  });
  // نهاية اختبارات التحقق

  // بداية اختبارات الجلسات: طلبات حقيقية إلى خادم محلي، بلا هوية محقونة.
  const http = async (
    path,
    body,
    headers = {},
    method = body ? "POST" : "GET",
  ) => {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}${path}`,
      {
        method,
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
      },
    );
    const cookie = response.headers.get("set-cookie")?.split(";")[0];
    const data = response.headers.get("content-type")?.includes("json")
      ? await response.json()
      : null;
    return { status: response.status, data, cookie };
  };
  const login = async (secret = password, name = "student") => {
    const result = await http("/auth/login", {
      username: name,
      password: secret,
    });
    assert.equal(result.status, 200);
    assert.ok(result.cookie && result.data.token);
    return {
      cookie: { cookie: result.cookie },
      bearer: { authorization: "Bearer " + result.data.token },
    };
  };
  const member = async (headers) =>
    (await http("/users", undefined, headers)).status;
  const lastCode = () => mail.at(-1).text.match(/[0-9]{6}/)[0];

  delete process.env.FCM_PROJECT_ID;
  await t.test("الجهاز يتبع الجلسة ويُلغى عند الخروج",async()=>{
    const path="/hub/push", token="X".repeat(100);
    assert.equal((await http(path,{token})).status,401);
    const a=await login();
    assert.equal((await http(path,{token},a.cookie)).status,503);
    process.env.FCM_PROJECT_ID="offline-test";
    try{
      assert.equal((await http(path,{token:"short"},a.cookie)).status,400);
      for(const value of [token,token,token+"Z"])
        assert.equal((await http(path,{token:value},a.cookie)).status,204);
      assert.deepEqual((await pg.query("SELECT device_token FROM mobile_push")).rows,[{device_token:token+"Z"}]);
      // محاكاة الإرسال دون اتصال بخدمات Google أو استخدام مفاتيح حقيقية
      const original=globalThis.fetch;
      const sent=[];
      try{
        globalThis.fetch=async(url,options)=>{
          sent.push(JSON.parse(options.body).message);
          return new Response("{}");
        };
        await pg.exec("INSERT INTO users(id,username,gender) VALUES (9801,'pushsender','male'),(9802,'othersection','female')");
        await fixture.exports.notifyDevices(9801,{peer:1});
        assert.equal(sent.length,1);
        assert.deepEqual(sent[0].data,{event:"refresh"});
        assert.equal(sent[0].notification,undefined);
        assert.equal(sent[0].token,token+"Z");
        await fixture.exports.notifyDevices(9802,{peer:1});
        await pg.exec("INSERT INTO member_blocks(owner_id,peer_id) VALUES(1,9801)");
        await fixture.exports.notifyDevices(9801,{peer:1});
        assert.equal(sent.length,1);
      }finally{
        globalThis.fetch=original;
        await pg.exec("DELETE FROM member_blocks WHERE peer_id=9801; DELETE FROM users WHERE id IN (9801,9802)");
      }
      await http("/auth/logout",{},a.cookie);
      assert.equal((await pg.query("SELECT * FROM mobile_push")).rows.length,0);
      assert.equal((await http(path,{token},a.bearer)).status,401);
    }finally{delete process.env.FCM_PROJECT_ID}
  });
  await t.test("عرض التعليقات وإضافتها بجلسة حقيقية من قاعدة فارغة",async()=>{
    await pg.exec("INSERT INTO posts(id,user_id,content) VALUES(1,1,'test')");
    const path="/posts/1/comments",me=await login();
    assert.equal((await http(path)).status,401);
    assert.equal((await http(path,{content:"ممنوع"})).status,401);
    assert.deepEqual((await http(path,undefined,me.cookie)).data,[]);
    assert.equal((await http(path,{content:"   "},me.cookie)).status,400);
    assert.equal((await http(path,{content:"تعليق"},me.cookie)).status,201);
    const [row]=(await http(path,undefined,me.bearer)).data;
    assert.equal(row.content,"تعليق");
    assert.equal(row.author.email,undefined);
    assert.equal(row.author.passwordHash,undefined);
    await http("/auth/logout",{},me.cookie);
  });
  await t.test("إعادة ترقية التعليقات تبقي الصفوف والفهارس", async()=>{
    await pg.exec(commentsMigration);
    assert.deepEqual((await pg.query("SELECT content FROM post_comments WHERE post_id=1")).rows,[{content:"تعليق"}]);
    assert.equal((await pg.query("SELECT indexname FROM pg_indexes WHERE tablename='post_comments' AND indexname IN ('post_comments_post_idx','post_comments_created_idx')")).rows.length,2);
  });
  await t.test("خمس محاولات دخول فاشلة ثم انتظار وانتهاء المهلة", async () => {
    const wrong = { username: "STUDENT", password: "incorrect" };
    for (let i = 0; i < 5; i++)
      assert.equal((await http("/auth/login", wrong)).status, 401);
    assert.equal(
      (await http("/auth/login", { username: "student", password })).status,
      429,
    );
    await pg.exec(
      "UPDATE auth_limits SET expires_at=now()-interval '1 minute'",
    );
    assert.equal(await member((await login()).cookie), 200);
  });
  await t.test(
    "الخروج من جهاز واحد يبقي الجلسة الثانية والخروج الشامل يلغيها",
    async () => {
      const a = await login(),
        b = await login();
      assert.equal(await member(a.bearer), 200);
      assert.equal(
        await member({ ...a.cookie, authorization: "Bearer invalid" }),
        401,
      );
      assert.equal((await http("/auth/logout", {}, a.cookie)).status, 204);
      assert.equal(await member(a.bearer), 401);
      assert.equal(await member(b.cookie), 200);
      assert.equal((await http("/auth/logout-all", {})).status, 401);
      assert.equal((await http("/auth/logout-all", {}, b.bearer)).status, 204);
      assert.equal(await member(b.cookie), 401);
      assert.equal(await member(b.bearer), 401);
    },
  );
  await t.test("لا يمكن لعضو منح نفسه صلاحية إدارة أو تعطيل آخر", async () => {
    const a = await login();
    assert.equal((await http("/admin/login", {}, a.bearer)).status, 404);
    assert.equal(
      (await http("/admin/users/2/admin", { value: true }, a.bearer)).status,
      403,
    );
    assert.equal(
      (await http("/admin/users/2/active", { value: false }, a.cookie)).status,
      403,
    );
  });
  await t.test("تعطيل العضو يلغي الجلسات حتى بعد إعادة التفعيل", async () => {
    await pg.exec(
      "UPDATE users SET is_admin=true, is_main_admin=true WHERE id=2",
    );
    const owner = await login(password, "other"),
      a = await login();
    const active = (value) =>
      http("/admin/users/1/active", { value }, owner.bearer);
    assert.equal((await active(false)).status, 200);
    assert.equal(await member(a.cookie), 401);
    assert.equal(await member(a.bearer), 401);
    assert.equal(
      (await http("/auth/login", { username: "student", password })).status,
      401,
    );
    assert.equal((await active(true)).status, 200);
    assert.equal(await member(a.bearer), 401);
    assert.equal(await member(owner.bearer), 200);
  });
  await t.test(
    "تغيير الدور الإداري يتطلب دخولاً جديداً ولا يتيح تعديل المشرف الرئيسي",
    async () => {
      const owner = await login(password, "other"),
        a = await login();
      const role = (value) =>
        http("/admin/users/1/admin", { value }, owner.bearer);
      assert.equal((await role(true)).status, 200);
      assert.equal(await member(a.bearer), 401);
      const staff = await login();
      assert.equal(
        (await http("/admin/users/2/active", { value: false }, staff.bearer))
          .status,
        400,
      );
      assert.equal(
        (await http("/admin/users/2/admin", { value: false }, staff.bearer))
          .status,
        403,
      );
      assert.equal((await role(false)).status, 200);
      assert.equal(await member(staff.cookie), 401);
    },
  );
  await t.test("إبطال رمزي البريد بعد خمس محاولات خاطئة", async () => {
    await expireDelay();
    const a = await login();
    assert.equal(
      (await http(request, { ...change, newEmail: old }, a.bearer)).status,
      200,
    );
    const pair = codes();
    for (let i = 0; i < 5; i++)
      assert.equal(
        (await http(confirm, { ...pair, code: pair.newCode }, a.bearer)).status,
        400,
      );
    assert.equal((await http(confirm, pair, a.cookie)).status, 400);
    assert.equal(await ownEmail(), target);
  });
  const reset = (code, newPassword) =>
    http("/auth/reset-password", { email: target, code, newPassword });
  await t.test(
    "سقف المحاولات يلغي رمز الاستعادة ولا يغير كلمة المرور",
    async () => {
      await http("/auth/forgot-password", { email: target });
      const code = lastCode(),
        wrong = code === "100000" ? "200000" : "100000";
      for (let i = 0; i < 5; i++)
        assert.equal((await reset(wrong, randomUUID())).status, 400);
      assert.equal((await reset(code, randomUUID())).status, 400);
      await login();
    },
  );
  const changed = randomUUID();
  await t.test(
    "الاستعادة المتزامنة تنجح مرة واحدة وتلغي كل الجلسات",
    async () => {
      const a = await login(),
        b = await login();
      await http("/auth/forgot-password", { email: target });
      const code = lastCode();
      const results = await Promise.all([
        reset(code, changed),
        reset(code, changed),
      ]);
      assert.deepEqual(results.map((x) => x.status).sort(), [200, 400]);
      assert.ok(results.every((x) => !x.data.token));
      assert.equal(await member(a.cookie), 401);
      assert.equal(await member(b.bearer), 401);
      assert.equal(
        (await http("/auth/login", { username: "student", password })).status,
        401,
      );
      await login(changed);
    },
  );
  await t.test(
    "رمز التغيير مختلف الغرض عن الاستعادة وينهي جلسات الأجهزة",
    async () => {
      const a = await login(changed),
        b = await login(changed);
      assert.equal(
        (await http("/auth/request-password-change", {}, a.bearer)).status,
        200,
      );
      const code = lastCode(),
        newPassword = randomUUID();
      assert.equal((await reset(code, newPassword)).status, 400);
      assert.equal(
        (
          await http(
            "/auth/confirm-password-change",
            { code, newPassword },
            a.cookie,
          )
        ).status,
        200,
      );
      assert.equal(await member(b.bearer), 401);
      assert.equal(await member(a.cookie), 401);
      await login(newPassword);
    },
  );
  await t.test(
    "انتهاء مدة الرمز يمنع استخدام ملف الارتباط والرمز معاً",
    async () => {
      const a = await login(password, "other");
      await pg.exec(
        "UPDATE user_tokens SET expires_at=now()-interval '1 minute' WHERE user_id=2",
      );
      assert.equal(await member(a.cookie), 401);
      assert.equal(await member(a.bearer), 401);
    },
  );
  await t.test("قرار التعيين للمشرف الرئيسي وحده ولا يتكرر", async () => {
    const owner = await login(password, "other");
    const applicant = await http("/auth/register", {
      ...account,
      username: "applicant", ...await enroll("applicant@example.test"),
      email: "applicant@example.test",
    });
    const headers = { authorization: "Bearer " + applicant.data.token };
    await pg.query(
      "INSERT INTO admin_applications(user_id,full_name,contact_email) VALUES ($1,$2,$3)",
      [applicant.data.id, "Applicant", "applicant@example.test"],
    );
    const decide = (authHeaders) =>
      http(
        "/admin-applications/1",
        { status: "approved" },
        authHeaders,
        "PATCH",
      );
    assert.equal((await decide(headers)).status, 403);
    assert.equal((await decide(owner.bearer)).status, 200);
    assert.equal(await member(headers), 401);
    assert.equal((await decide(owner.cookie)).status, 409);
    const staff = await login(password, "applicant");
    assert.equal(
      (await http("/admin/users", undefined, staff.cookie)).status,
      200,
    );
  });
  await t.test(
    "حد طلبات الاستعادة يحافظ على استجابة موحدة ولا يرسل رسالة رابعة",
    async () => {
      const before = mail.length;
      const outcomes = [];
      for (let i = 0; i < 4; i++)
        outcomes.push(
          (await http("/auth/forgot-password", { email: "other@example.test" }))
            .data,
        );
      assert.equal(mail.length - before, 3);
      assert.deepEqual(outcomes[0], outcomes[3]);
    },
  );
  await t.test("روابط المتاجر وصلاحيات المراجعة",async()=>{
    const path="/management/stores";
    const data=[{name:"Store",url:"https://example.org/store",enabled:true},{name:"Other",url:"https://example.org/hidden",enabled:false}];
    assert.equal((await http(path)).status,401);
    assert.equal((await http(path, data,{testuser:"3"},"PUT")).status,403);
    assert.equal((await http(path,[{...data[0],url:"javascript:alert(1)"}],{testuser:"2"},"PUT")).status,400);
    assert.equal((await http(path,data,{testuser:"2"},"PUT")).status,200);
    assert.deepEqual((await http("/app/stores")).data,[data[0]]);
    assert.equal((await http("/profile/gender-request",{gender:"female"},{testuser:"3"})).status,400);
    const reason="أخطأت عند اختيار القسم أثناء إنشاء الحساب";
    assert.equal((await http("/profile/gender-request",{gender:"female",reason},{testuser:"3"})).status,200);
    const [pending]=(await http("/management/gender",undefined,{testuser:"2"})).data;
    assert.equal((await http("/management/gender",{...pending,approve:false},{testuser:"3"})).status,403);
    assert.equal((await http("/management/gender",{...pending,approve:false},{testuser:"2"})).status,200);
    assert.equal((await pg.query("select gender from users where id=3")).rows[0].gender,"male");
    assert.equal((await http("/profile/gender-request",{gender:"female",reason},{testuser:"3"})).status,200);
    assert.equal((await http("/management/gender",{...pending,approve:true},{testuser:"2"})).status,409);
    const [row]=(await http("/management/gender",undefined,{testuser:"2"})).data;
    assert.equal(row.id,3);assert.equal(row.reason,reason);
    const decide=()=>http("/management/gender",{...row,approve:true},{testuser:"2"});
    assert.equal((await decide()).status,200);
    assert.equal((await decide()).status,409);
    assert.equal((await pg.query("select gender from users where id=3")).rows[0].gender,"female");
  });
  await t.test("المراسلات الخاصة للطرفين فقط حتى بعد تغيير القسم",async()=>{
    await pg.exec("INSERT INTO users(id,username,display_name,gender,is_admin,is_main_admin) VALUES(41,'a','a','male',true,true),(42,'b','b','male',false,false),(43,'c','c','female',false,false),(44,'d','d','female',false,false),(45,'e','e','male',false,false)");
    const me={testuser:"41"}, msg={content:"مرحبا",senderId:44};
    assert.equal((await http("/direct/42")).status,401);
    assert.equal((await http("/direct/43",msg,me)).status,403);
    assert.equal((await http("/direct/41",msg,me)).status,400);
    assert.equal((await http("/direct/42",msg,me)).status,201);
    assert.equal((await http("/direct/44",msg,{testuser:"43"})).status,201);
    assert.equal((await http("/direct/41",undefined,{testuser:"42"})).data.messages[0].userId,41);
    assert.equal((await http("/direct/41",undefined,{testuser:"45"})).data.messages.length,0);
    assert.equal((await http("/direct",undefined,me)).data.length,1);
    await pg.exec("UPDATE users SET gender='female' WHERE id=42");
    assert.equal((await http("/direct/42",undefined,me)).status,403);
    assert.equal((await http("/direct",undefined,me)).data.length,0);
    await pg.exec("UPDATE users SET gender='female' WHERE id=41");
    assert.equal((await http("/direct/42",undefined,me)).data.messages.length,0);
    await pg.exec("UPDATE users SET is_active=false WHERE id=42");
    assert.equal((await http("/direct/42",msg,me)).status,403);
  });
  await t.test("آخر رسالة صوتية تظهر بعد 200 رسالة",async()=>{
    await pg.exec("INSERT INTO chat_groups(id,gender) VALUES(1,'male'); INSERT INTO chat_messages(group_id,user_id,content) SELECT 1,1,'test' FROM generate_series(1,202)");
    const path="/chat/groups/1/messages",me={testuser:"1"},audioUrl="https://res.cloudinary.com/test/video/upload/a.webm";
    assert.equal((await http(path,{content:"صوت",audioUrl},me)).status,201);
    const rows=(await http(path,undefined,me)).data;
    assert.equal(rows.length,200);assert.equal(rows.at(-1).audioUrl,audioUrl);
  });
  await t.test("النشر بموافقة السائل فقط وعلى نفس الإجابة",async()=>{
    const answeredAt=new Date().toISOString();
    await pg.query("INSERT INTO fatawa (user_id,question_text,answer_text,status,answered_at) VALUES(1,'question','answer','answered',$1)",[answeredAt]);
    const send=(user,consent,stamp=answeredAt)=>http('/fatawa/1/publish',{consent,answeredAt:stamp},{testuser:String(user)});
    assert.equal((await send(2,true)).status,403);
    assert.equal((await send(1,false)).status,403);
    assert.equal((await send(1,true,'stale')).status,400);
    assert.equal((await send(1,true)).status,200);
    const item=(await http('/fatawa/public')).data[0];
    assert.equal(item.userId,undefined);
    assert.equal(item.askerName,undefined);
  });
  const a={testuser:"2"},b={testuser:"3"},c={testuser:"43"},d={testuser:"44"};
  await t.test("الصيانة والإغلاق للمشرف الرئيسي فقط مع طريق إعادة الفتح",async()=>{
    const control=(closed,maintenance,who=a)=>http("/availability",{closed,maintenance},who,"PUT");
    assert.equal((await control(true,true,b)).status,403);
    assert.equal((await control(true,false)).status,200);
    for(const url of ["/auth/register/code","/auth/register","/AUTH/REGISTER/"])assert.equal((await http(url,{})).status,403);
    assert.equal((await control(false,true)).status,200);
    assert.equal((await http("/direct",undefined,b)).status,503);
    assert.equal((await http("/direct",undefined,a)).status,200);
    assert.equal((await control(false,false)).status,200);
    assert.equal((await http("/direct",undefined,b)).status,200);
  });
  await t.test("الحظر يعمل في الاتجاهين ولا تكشف التنبيهات المراسلات المحظورة",async()=>{
    assert.equal((await http("/hub")).status,401);
    assert.equal((await http("/hub",undefined,d)).data.alerts[0].kind,"dm");
    assert.equal((await http("/hub/block",{id:43,on:true},d)).status,200);
    assert.equal((await http("/direct/44",{content:"x"},c)).status,403);
    assert.equal((await http("/direct/43",undefined,d)).status,403);
    assert.deepEqual((await http("/direct",undefined,c)).data,[]);
    assert.deepEqual((await http("/hub",undefined,d)).data.alerts,[]);
    await http("/hub/block",{id:43,on:false},d);
    assert.equal((await http("/direct/44",undefined,c)).status,200);
  });
  await t.test("البلاغات وطلبات الحذف تتطلب ملكية ومراجعة وحفظ المحفوظات بعد إعادة الترقية",async()=>{
    const report={kind:"post",target:1,reason:"محتوى يحتاج مراجعة"};
    assert.equal((await http("/hub/case",report,b)).status,201);
    assert.equal((await http("/hub/case",report,b)).status,409);
    assert.equal((await http("/hub/admin",undefined,b)).status,403);
    const ticket=(await http("/hub/admin",undefined,a)).data.cases[0];
    assert.equal(ticket.author,1);
    const decision={id:ticket.id,decision:"resolve"};
    assert.equal((await http("/hub/admin/review",decision,b)).status,403);
    assert.equal((await http("/hub/admin/review",decision,a)).status,200);
    assert.equal((await http("/hub/admin/review",decision,a)).status,409);
    assert.equal((await http("/hub/case",{...report,kind:"deletion"},b)).status,403);
    assert.equal((await http("/hub/case",{...report,kind:"deletion",target:3},b)).status,201);
    await http("/hub/save",{id:1,on:true},b);
    await pg.exec(launchSQL);
  await pg.exec(await readFile("../../lib/db/migrations/mobile-push.sql","utf8"));
    const result=(await http("/hub",undefined,b)).data;
    assert.deepEqual(result.saved,[1]);assert.ok(result.deletion);
    assert.equal((await http("/hub/admin/review",{...decision,id:result.deletion},a)).status,409);
    await http("/hub/cancel",{},b);
    assert.equal((await http("/hub",undefined,b)).data.deletion,null);
    assert.deepEqual((await http("/hub",undefined,c)).data.saved,[]);
    assert.equal((await pg.query("SELECT content FROM posts WHERE id=1")).rows[0].content,"test");
  });
  await t.test("إخفاء التعليق واستعادته دون تغيير النص",async()=>{
    const target=(await pg.query("SELECT id FROM post_comments WHERE post_id=1 LIMIT 1")).rows[0].id;
    const url="/posts/1/comments";
    const original=(await http(url,undefined,b)).data;
    assert.equal((await http("/hub/case",{kind:"comment",target,reason:"مراجعة التعليق المرفق"},b)).status,201);
    const ticket=(await http("/hub/admin",undefined,a)).data.cases.find(x=>x.kind==="comment");
    const hide=(who,hidden)=>http("/hub/admin/comment",{id:ticket.id,hidden},who);
    assert.equal((await hide(b,true)).status,403);
    assert.equal((await hide(a,true)).status,200);
    assert.equal((await http(url,undefined,b)).data.length,original.length-1);
    assert.equal((await hide(a,false)).status,200);
    assert.deepEqual((await http(url,undefined,b)).data,original);
  });
  await t.test("الشارات والتنبيهات والإحصاءات",async()=>{
    const badge={id:43,badge:"scholar"};
    assert.equal((await http("/hub/admin/badge",badge,c)).status,403);
    assert.equal((await http("/hub/admin/badge",badge,a)).status,200);
    await pg.exec("INSERT INTO meetings(title,kind,scheduled_for) VALUES('درس','live',now()+interval '1 day')");
    const x=(await http("/hub",undefined,c)).data;
    assert.equal(x.badges[43],"scholar");
    assert.ok(x.alerts.some(n=>n.kind==="meeting"));
    assert.equal((await http("/hub/seen",{stamp:x.stamp},c)).status,200);
    assert.equal((await http("/visit",{})).status,204);
    assert.equal((await http("/hub/admin",undefined,a)).data.stats.visits,1);
  });
  await t.test("دفعة محلية متزامنة على حسابات معزولة",async()=>{
    const start=Date.now();
    const jobs=await Promise.all(Array.from({length:40},(_,i)=>http("/hub",undefined,i%2?c:b)));
    assert.ok(jobs.every((r,i)=>r.status===200 && r.data.saved.length===(i%2?0:1)));
    console.log("Local batch ms",Date.now()-start);
  });
  await t.test("قصة صوتية، مشاهدات فريدة، وخصوصية قائمة المشاهدين",async()=>{
    const story=await http("/stories",{content:"صوت",audioUrl:"https://res.cloudinary.com/test/video/upload/a.m4a"},c);
    assert.equal(story.status,201);
    const url="/stories/"+story.data.id+"/views"
    for(const who of [c,d,d])assert.equal((await http(url,{},who)).status,204)
    assert.equal((await http(url,undefined,d)).status,403)
    assert.equal((await http(url,undefined,c)).data.length,1)
    await pg.exec(social)
    assert.equal((await http(url,undefined,c)).data[0].id,44)
    await pg.exec("UPDATE stories SET expires_at=now()-interval '1 minute'")
    assert.equal((await http(url,undefined,c)).status,403)
  })
  await t.test("صورة العضو وتصفّح منشوراته دون منشورات حساب آخر",async()=>{
    const avatarUrl="https://res.cloudinary.com/demo/image/upload/test.jpg"
    assert.equal((await call("/users/me",{avatarUrl},43,"PATCH")).data.avatarUrl,avatarUrl)
    assert.equal((await call("/users/me",{avatarUrl:"https://example.test/a.jpg"},43,"PATCH")).status,400)
    await pg.exec("INSERT INTO posts(id,user_id,content) SELECT n,43,'منشور' FROM generate_series(200,224) AS n")
    const page=(await http("/profile/posts",undefined,c)).data
    assert.equal(page.posts.length,24)
    assert.equal(page.posts[0].author.avatarUrl,avatarUrl)
    assert.ok(page.posts.every(post=>post.userId===43))
    const next=(await http("/profile/posts?before="+page.next,undefined,c)).data
    assert.equal(next.posts[0].id,200)
    assert.ok((await http("/profile/posts",undefined,d)).data.posts.every(post=>post.userId===44))
  })
  await t.test("البحث يلتزم بالقسم رغم تغيير المعاملات ولا يعرض القائمة لغير المشرف",async()=>{
    await pg.exec("UPDATE users SET country='Nablus',display_name='UniqueMember' WHERE id=43")
    assert.equal((await http("/users/43",undefined,{testuser:"45"})).status,404)
    assert.equal((await http("/users/45",undefined,c)).status,404)
    assert.equal((await http("/users/43",undefined,d)).status,200)
    assert.equal((await http("/users/43",undefined,{testuser:"41"})).status,200)
    for(const term of ["UniqueMember","Nablus","@c"]){
      assert.ok(!(await http("/users?q="+term,undefined,{testuser:"45"})).data.some(x=>x.id===43))
      assert.ok((await http("/users?q="+term,undefined,d)).data.some(x=>x.id===43))
    }
    assert.deepEqual((await http("/users?q=UniqueMember&gender=female",undefined,{testuser:"45"})).data,[])
    assert.deepEqual((await http("/users?q=@e",undefined,c)).data.filter(x=>x.id===45),[])
    assert.ok((await http("/users",undefined,{testuser:"41"})).data.some(x=>x.id===43))
    assert.deepEqual((await http("/users?q=%25",undefined,d)).data,[])
  })
  await t.test("اختبار العقيدة وإنشاء الأسئلة والتصحيح وإعادة التهيئة",async()=>{
    const admin={testuser:"41"},input={title:"العقيدة",level:"beginner",subject:"aqeedah",questions:[{prompt:"سؤال",options:["5","4","9","7"],correctIndex:3}]}
    assert.equal((await http("/tests",input,c)).status,403)
    assert.equal((await http("/tests",{...input,questions:[{...input.questions[0],correctIndex:4}]},admin)).status,400)
    const made=await http("/tests",input,admin)
    assert.equal(made.status,201)
    await pg.exec(quiz)
    const path="/tests/"+made.data.id
    assert.equal((await http(path,undefined,c)).data.questions[0].options[3],"7")
    assert.equal((await http(path+"/attempt",{answers:[3]},c)).data.score,1)
    assert.equal((await http("/tests?subject=aqeedah",undefined,d)).data.find(x=>x.id===made.data.id).questionCount,1)
  })
  await t.test("تثبيت خاص بالعضو وتنبيهات القروبات في القسم المسموح",async()=>{
    await pg.exec("INSERT INTO chat_groups(id,gender,name) VALUES(22,'female','جلسة')")
    assert.equal((await http('/chat/groups/1/pin',{pin:true},c)).status,403)
    assert.equal((await http('/chat/groups/22/pin',{pin:true},c)).status,200)
    assert.equal((await http('/chat/groups',undefined,c)).data[0].pinned,true)
    assert.equal((await http('/chat/groups',undefined,d)).data[0].pinned,false)
    const previousMale=(await http("/hub/mobile",undefined,{testuser:"45"})).data.alerts
    assert.equal((await http('/chat/groups/22/messages',{content:"تجربة"},d)).status,201)
    const mobile=async(who)=>(await http("/hub/mobile",undefined,who)).data.alerts
    const item=(await mobile(c)).find(a=>a.kind==="group")
    assert.deepEqual(Object.keys(item).sort(),["at","kind"])
    assert.ok(item.at>0)
    assert.equal((await mobile(d)).some(a=>a.kind==="group"),false)
    assert.deepEqual(await mobile({testuser:"45"}),previousMale)
    const alert=async(who)=>(await http("/hub",undefined,who)).data.alerts.some(n=>n.kind==="group"&&n.target===22)
    assert.equal(await alert(c),true);assert.equal(await alert(d),false);assert.equal(await alert({testuser:"45"}),false)
  })
  await t.test("لا يُعاد استخدام المرفق ولا تُعرض وسائط الخاص بعد الحظر أو من حساب ثالث",async()=>{
    const {seal,unseal,allowedAsset}=fixture.exports,bytes=Buffer.from('media'),sealed=seal(bytes)
    assert.deepEqual(unseal(sealed.data,sealed.secret),bytes)
    const ids=[randomUUID(),randomUUID()]
    for(const id of ids)await pg.query("INSERT INTO room_assets VALUES($1,43,'url','secret','video/mp4')",[id])
    const msg={content:'فيديو',assetId:ids[0]}
    assert.equal((await http('/direct/43',msg,d)).status,403)
    assert.equal((await http('/direct/44',msg,c)).status,201)
    assert.equal((await http('/direct/44',msg,c)).status,403)
    assert.ok((await http("/hub/mobile",undefined,d)).data.alerts.some(a=>a.kind==="dm"))
    const last=(await http('/direct/43',undefined,d)).data.messages.at(-1)
    assert.equal(last.mime,"video/mp4");assert.equal(last.secret,undefined)
    assert.equal((await allowedAsset(ids[0],44)).mime,"video/mp4")
    assert.equal(await allowedAsset(ids[0],2),undefined)
    await http("/hub/block",{id:43,on:true},d)
    assert.equal(await allowedAsset(ids[0],44),undefined)
    assert.equal((await http('/chat/groups/22/messages',{...msg,assetId:ids[1]},c)).status,201)
    assert.ok(await allowedAsset(ids[1],43));assert.equal(await allowedAsset(ids[1],45),undefined)
    assert.equal((await http('/chat/groups/22/messages',undefined,c)).data.at(-1).mime,'video/mp4')
  })
  await t.test("Google يوجّه الجديد للتسجيل ويربط الحساب بعد إكمال البيانات فقط",async()=>{
    Object.assign(process.env,{GOOGLE_LOGIN_ID:'fake',GOOGLE_LOGIN_SECRET:'fake',GOOGLE_LOGIN_CALLBACK:'https://example.test/callback'})
    const start=async()=>{
      const auth=await http('/google/start',{link:false})
      const state=new URL(auth.data.url).searchParams.get('state')
      const res=await fetch('http://127.0.0.1:'+server.address().port+'/google/callback?code=x&state='+state,{redirect:'manual',headers:{cookie:auth.cookie}})
      return {cookie:auth.cookie,location:res.headers.get('location')}
    }
    const fresh=await start();assert.equal(fresh.location,"/register?google=complete")
    const signup={...account,email:googleIdentity.email,username:"fresh_google",linkGoogle:true}
    assert.equal((await http("/auth/register",signup)).status,410)
    assert.equal((await http("/auth/register",{...signup,email:"other@gmail.com"},{cookie:fresh.cookie})).status,410)
    assert.equal((await http("/auth/register",signup,{cookie:fresh.cookie})).status,201)
    assert.equal((await start()).location,"/home")
    googleIdentity.sub="different"
    assert.equal((await start()).location,"/login?google=unlinked")
  })
  // نهاية اختبارات الجلسات
});
