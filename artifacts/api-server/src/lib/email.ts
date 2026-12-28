import { logger } from "./logger";
import nodemailer from "nodemailer";

export type SendEmailInput = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
};

// نحدد المزود صراحة حتى لا تغيّر مفاتيح قديمة مسار الرسائل تلقائيًا.
function provider() {
  return process.env.EMAIL_PROVIDER?.trim().toLowerCase() || "gmail";
}

function resendConfig() {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM?.trim();
  if (!key || !from || !/^[^\s,;<>@]+@[^\s,;<>@]+$/.test(from)) return null;
  return { key, from };
}

async function sendViaResend(input: SendEmailInput) {
  const config = resendConfig();
  if (!config) return { delivered: false, reason: "email-not-configured" };

  // لا نتبع التحويلات ولا نعيد إرسال الرمز عبر مزود آخر عند انقطاع الرد.
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
        "User-Agent": "TollabAl3ilm/1.0",
      },
      body: JSON.stringify({
        from: `Students of Islamic Law <${config.from}>`,
        to: [input.to],
        subject: input.subject,
        text: input.text,
        html: input.html,
        reply_to: input.replyTo,
      }),
    });
    if (response.ok) {
      const data = (await response.json()) as { id?: unknown };
      // المعرّف يؤكد قبول الطلب فقط، ولا يضمن وصول الرسالة إلى الوارد.
      if (typeof data?.id === "string" && data.id.trim()) return { delivered: true };
    } else {
      await response.body?.cancel();
    }
    logger.warn({ status: response.status }, "Email request not accepted");
  } catch {
    logger.error("Email API delivery failed");
  }
  return { delivered: false, reason: "resend-failed" };
}

function createTransporter() {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) return null;
  return nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });
}

export async function sendEmail(input: SendEmailInput): Promise<{
  delivered: boolean;
  reason?: string;
}> {
  if (provider() === "resend") return sendViaResend(input);
  if (provider() !== "gmail") return { delivered: false, reason: "email-not-configured" };
  const transporter = createTransporter();
  const from = process.env.GMAIL_USER;

  // بداية الإرسال: لا نسجل المستلم أو العنوان أو محتوى الرسالة أو رد المزود.
  if (!transporter || !from) {
    logger.warn("Email transport not configured");
    return { delivered: false, reason: "email-not-configured" };
  }

  try {
    await transporter.sendMail({
      from: `Students of Islamic Law <${from}>`,
      to: input.to,
      subject: input.subject,
      text: input.text,
      ...(input.html ? { html: input.html } : {}),
      ...(input.replyTo ? { replyTo: input.replyTo } : {}),
    });

    return { delivered: true };
  } catch {
    logger.error("Email delivery failed");
    return { delivered: false, reason: "gmail-smtp-failed" };
  }
  // نهاية الإرسال
}

export function isEmailConfigured(): boolean {
  if (provider() === "resend") return !!resendConfig();
  return provider() === "gmail" && !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}
