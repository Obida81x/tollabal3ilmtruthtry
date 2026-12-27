import pino from "pino";

const isProduction = process.env.NODE_ENV === "production";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  // بداية الحجب الاحتياطي للسجلات المنظمة، حتى عند إضافة سجل جديد.
  redact: [
    ...[
      "code",
      "newCode",
      "email",
      "newEmail",
      "token",
      "password",
      "newPassword",
      "currentPassword",
      "codeHash",
      "passwordHash",
      "passwordSalt",
      "tokenHash",
      "to",
      "replyTo",
      "subject",
      "text",
      "html",
      "err",
      "body",
    ].flatMap((key) => [key, `*.${key}`]),
    "req.headers.authorization",
    "req.headers.cookie",
    "res.headers['set-cookie']",
  ],
  // نهاية الحجب
  ...(isProduction
    ? {}
    : {
        transport: {
          target: "pino-pretty",
          options: { colorize: true },
        },
      }),
});
