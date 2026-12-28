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
