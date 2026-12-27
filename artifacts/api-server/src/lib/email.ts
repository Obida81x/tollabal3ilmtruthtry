import { logger } from "./logger";
import nodemailer from "nodemailer";

export type SendEmailInput = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
};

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
  return !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}
