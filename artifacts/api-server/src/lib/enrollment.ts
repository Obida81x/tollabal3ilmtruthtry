import {
  createHmac,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";
import type { Request, Response } from "express";
import { allow, tooMany } from "./limits";
import { sendEmail, isEmailConfigured } from "./email";

// بداية التحقق قبل إنشاء الحساب. نربط الرمز بعنوان البريد وتحدٍّ عشوائي ولا نخزن نص الرمز.
function signature(email: string, challenge: string, code: string) {
  return createHmac("sha256", process.env.SESSION_SECRET!)
    .update(JSON.stringify(["enrollment", email, challenge, code]))
    .digest("hex");
}
export async function requestEnrollment(req: Request, res: Response) {
  const parsed = z.string().trim().email().max(254).safeParse(req.body?.email);
  if (!parsed.success) {
    res.sendStatus(400);
    return;
  }
  const email = parsed.data.toLowerCase();
  if (!isEmailConfigured()) {
    res.sendStatus(503);
    return;
  }
  if (
    !(await allow("signup-ip", req.ip ?? "unknown", 30)) ||
    !(await allow("signup-minute", email, 1, 60)) ||
    !(await allow("signup-address", email, 4))
  )
    return tooMany(res);
  const code = String(randomInt(100000, 1000000));
  const challenge = Date.now() + "." + randomUUID();
  const text =
    "رمز التحقق لإنشاء حسابك في مجتمع طلبة العلم هو " +
    code +
    " . ينتهي خلال عشر دقائق. إذا لم تطلبه تجاهل الرسالة ولا تشارك الرمز.";
  const result = await sendEmail({
    to: email,
    subject: "تأكيد بريدك في مجتمع طلبة العلم",
    text,
    html:
      '<div dir="rtl" lang="ar" style="padding:28px;background:#fff5e6;color:#003d39;border-top:5px solid #ffba08;border-radius:18px;font-family:Arial"><img src="https://tollabal3ilmtruthtry-api-server.vercel.app/icon-192.png?v=2" alt="" width="52" height="52" style="border-radius:12px"><h2>مجتمع طلبة العلم</h2><p>أدخل هذا الرمز لتأكيد بريدك وإتمام التسجيل.</p><strong dir="ltr" style="font-size:32px;letter-spacing:7px">' +
      code +
      "</strong><p>صالح لعشر دقائق. إذا لم تطلبه تجاهل الرسالة ولا تشارك الرمز.</p></div>",
  });
  if (!result.delivered) {
    res.sendStatus(503);
    return;
  }
  res.json({ challenge: challenge + "." + signature(email, challenge, code) });
}
export async function validEnrollment(
  email: string,
  body: Record<string, unknown>,
) {
  const { challenge, code } = body;
  if (
    typeof challenge !== "string" ||
    !/^\d{13}\.[a-f0-9-]{36}\.[a-f0-9]{64}$/.test(challenge) ||
    typeof code !== "string" ||
    !/^\d{6}$/.test(code)
  )
    return false;
  const [created, nonce, mac] = challenge.split(".");
  const age = Date.now() - Number(created);
  if (
    age < 0 ||
    age > 600000 ||
    !(await allow("signup-check", email, 10, 600)) ||
    !(await allow("signup-code", challenge, 5, 600))
  )
    return false;
  return (
    timingSafeEqual(
      Buffer.from(mac!),
      Buffer.from(signature(email, created + "." + nonce, code)),
    ) && (await allow("signup-used", challenge, 1, 610))
  );
}
// نهاية التحقق من بريد العضو الجديد
