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

function gmailApiConfig() {
  const from = process.env.GMAIL_USER?.trim();
  const clientId = process.env.GMAIL_CLIENT_ID?.trim();
  const clientSecret = process.env.GMAIL_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GMAIL_REFRESH_TOKEN?.trim();
  if (!from || !clientId || !clientSecret || !refreshToken) return null;
  return { from, clientId, clientSecret, refreshToken };
}

async function sendViaGmailApi(input: SendEmailInput) {
  const config = gmailApiConfig();
  if (!config) return { delivered: false, reason: "email-not-configured" };

  // رسالة التحقق مخصصة لمستلم واحد، ولا نسمح بإضافة عناوين أو ترويسات.
  const address = /^[^\s,;<>@"]+@[^\s,;<>@"]+$/;
  if (!address.test(config.from) || !address.test(input.to) ||
      (input.replyTo && !address.test(input.replyTo)) || /[\r\n]/.test(input.subject)) {
    return { delivered: false, reason: "invalid-mail-header" };
  }
  try {
    // نستخدم المكتبة لبناء الرسالة العربية في الذاكرة فقط، دون فتح اتصال SMTP.
    const composer = nodemailer.createTransport({
      streamTransport: true,
      buffer: true,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    const { message } = await composer.sendMail({
      from: { name: "Students of Islamic Law", address: config.from },
      to: { name: "", address: input.to },
      subject: input.subject,
      text: input.text,
      ...(input.html ? { html: input.html } : {}),
      ...(input.replyTo ? { replyTo: input.replyTo } : {}),
    });
    // مهلة واحدة للطلبين. لا نسجل الرموز ولا نرسلها إلى عنوان مُعاد توجيهه.
    const signal = AbortSignal.timeout(10000);
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", redirect: "error", signal,
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: config.clientId,
        client_secret: config.clientSecret,
        refresh_token: config.refreshToken,
      }),
    });
    if (!tokenResponse.ok) {
      await tokenResponse.body?.cancel();
      logger.warn({ status: tokenResponse.status }, "Gmail authorization failed");
      return { delivered: false, reason: "gmail-authorization-failed" };
    }
    const token = (await tokenResponse.json()) as { access_token?: unknown };
    if (typeof token?.access_token !== "string" || !token.access_token.trim()) {
      return { delivered: false, reason: "gmail-authorization-failed" };
    }
    const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST", redirect: "error", signal,
      headers: {
        Authorization: `Bearer ${token.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw: message.toString("base64url") }),
    });
    if (response.ok) {
      const data = (await response.json()) as { id?: unknown };
      if (typeof data?.id === "string" && data.id.trim()) return { delivered: true };
    } else {
      await response.body?.cancel();
    }
    logger.warn({ status: response.status }, "Gmail request not accepted");
  } catch {
    // قد يكون الإرسال قد تم بالفعل عند انقطاع الرد، فلا نكرر الطلب.
    logger.error("Gmail API delivery failed");
  }
  return { delivered: false, reason: "gmail-api-failed" };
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
  if (provider() === "gmail-api") return sendViaGmailApi(input);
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
  if (provider() === "gmail-api") return !!gmailApiConfig();
  if (provider() === "resend") return !!resendConfig();
  return provider() === "gmail" && !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}
