// اختبار معزول بلا مفاتيح حقيقية أو اتصالات خارجية.
import test from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import { sendEmail, isEmailConfigured } from "../src/lib/email.ts";

const input = {
  to: "member@example.test", subject: "رمز", text: "123456",
  html: "<p>123456</p>", replyTo: "reply@example.test",
};

test("اختيار مزود البريد وإرسال الأكواد", async (t) => {
  const previous = process.env;
  process.env = { ...previous, GMAIL_USER: "a@example.test", GMAIL_APP_PASSWORD: "test" };
  t.after(() => { process.env = previous; });
  delete process.env.EMAIL_PROVIDER;
  delete process.env.RESEND_API_KEY;
  delete process.env.RESEND_FROM;
  const smtp = t.mock.method(nodemailer, "createTransport", () => ({ sendMail: async () => ({}) }));
  const http = t.mock.method(globalThis, "fetch", async () => Response.json({ id: "accepted" }));
  assert.equal((await sendEmail(input)).delivered, true);
  for (const mode of ["unknown", "resend"]) {
    process.env.EMAIL_PROVIDER = mode;
    assert.equal(isEmailConfigured(), false);
    assert.equal((await sendEmail(input)).delivered, false);
  }
  assert.equal(http.mock.callCount(), 0);
  process.env.RESEND_API_KEY = "test";
  process.env.RESEND_FROM = "sender@example.test";
  assert.equal(isEmailConfigured(), true);
  assert.equal((await sendEmail(input)).delivered, true);
  const [url, options] = http.mock.calls[0].arguments;
  assert.equal(url, "https://api.resend.com/emails");
  assert.equal(options.redirect, "error");
  assert.equal(options.method, "POST");
  assert.equal(options.headers.Authorization, "Bearer test");
  assert.ok(options.signal instanceof AbortSignal);
  assert.deepEqual(JSON.parse(options.body), {
    from: "Students of Islamic Law <sender@example.test>", to: [input.to],
    text: input.text, subject: input.subject, html: input.html, reply_to: input.replyTo,
  });
  // رفض الطلب أو غياب المعرّف أو انقطاع الشبكة لا يؤدي لإرسال مكرر.
  for (const reply of [
    async () => Response.json({ id: "ignored" }, { status: 429 }),
    async () => Response.json({}),
    async () => new Response("invalid"),
    async () => { throw new Error(input.text); },
  ]) {
    http.mock.mockImplementation(reply);
    assert.deepEqual(await sendEmail(input), { delivered: false, reason: "resend-failed" });
  }
  assert.equal(smtp.mock.callCount(), 1);
  assert.equal(http.mock.callCount(), 5);
});

test("إرسال Gmail عبر الويب بتفويض مخصص للحساب المرسل", async (t) => {
  const previous = process.env;
  process.env = {
    ...previous, EMAIL_PROVIDER: "gmail-api", GMAIL_USER: "sender@example.test",
    GMAIL_CLIENT_ID: "client", GMAIL_CLIENT_SECRET: "secret", GMAIL_REFRESH_TOKEN: "",
  };
  t.after(() => { process.env = previous; });
  const http = t.mock.method(globalThis, "fetch", async (url) =>
    url === "https://oauth2.googleapis.com/token"
      ? Response.json({ access_token: "temporary" })
      : Response.json({ id: "accepted" }));
  assert.equal(isEmailConfigured(), false);
  assert.equal((await sendEmail(input)).delivered, false);
  process.env.GMAIL_REFRESH_TOKEN = "refresh";
  assert.equal(isEmailConfigured(), true);
  for (const patch of [{ to: "a@example.test,b@example.test" }, { subject: "x\r\nBcc: x" }]) {
    assert.equal((await sendEmail({ ...input, ...patch })).delivered, false);
  }
  assert.equal(http.mock.callCount(), 0);
  assert.equal((await sendEmail(input)).delivered, true);
  const [[authUrl, auth], [url, options]] = http.mock.calls.map(call => call.arguments);
  assert.equal(authUrl, "https://oauth2.googleapis.com/token");
  assert.equal(auth.body.get("refresh_token"), "refresh");
  assert.equal(auth.redirect, "error");
  assert.equal(url, "https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
  assert.equal(options.redirect, "error");
  assert.equal(options.signal, auth.signal);
  assert.equal(options.headers.Authorization, "Bearer temporary");
  const { raw } = JSON.parse(options.body);
  assert.match(raw, /^[a-zA-Z0-9_-]+$/);
  const mime = Buffer.from(raw, "base64url").toString();
  assert.match(mime, /To: member@example\.test/i);
  assert.match(mime, /Reply-To: reply@example\.test/i);
  assert.match(mime, /123456/);
  assert.doesNotMatch(mime, /secret|temporary|refresh/);
  http.mock.mockImplementation(async () => new Response(null, { status: 401 }));
  assert.equal((await sendEmail(input)).reason, "gmail-authorization-failed");
  assert.equal(http.mock.callCount(), 3);
  http.mock.mockImplementation(async (url) => url === authUrl
    ? Response.json({ access_token: "temporary" }) : Response.json({}, { status: 429 }));
  assert.equal((await sendEmail(input)).reason, "gmail-api-failed");
  assert.equal(http.mock.callCount(), 5);
});
