import express, { type Express, type Request, type Response, type NextFunction } from "express";
import { originPolicy } from "./lib/origins";
import { pool } from "@workspace/db";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { identify } from "./lib/sessions";
import router from "./routes";
import { logger } from "./lib/logger";


const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          // نسجل قالب المسار فقط، دون روابط الملفات أو معاملات الطلب.
          route: req.raw?.route?.path,
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
    crossOriginOpenerPolicy: false,
    frameguard: { action: "deny" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  }),
);

// بداية حماية الطلبات: نتحقق من المصدر قبل قراءة البيانات ولا نخزّن ردود الحسابات.
app.use(originPolicy());
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret) {
  throw new Error("SESSION_SECRET env var is required");
}
app.set("trust proxy", 1);
const PgSession = connectPgSimple(session);
app.use(
  session({
    name: "sid",
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    store: new PgSession({
      // تستخدم الجلسات اتصال PostgreSQL نفسه وسياسة الشهادة نفسها.
      pool,
      errorLog: () => logger.error("Session store operation failed"),
      tableName: "session",
      createTableIfMissing: false,
    }),
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 30,
    },
  }),
);

// تمر جميع المسارات بوسيط موحّد للمتصفح والجوال قبل صلاحيات كل عملية.
app.use(identify);

app.use("/api", router);
// نهاية حماية الطلبات

// بداية معالجة الأخطاء: قد تتضمن أخطاء قاعدة البيانات نص الاستعلام ومدخلاته.
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  const status = (err as { status?: number } | null)?.status;
  const clientError = typeof status === "number" && status >= 400 && status < 500;
  req.log?.error({ status: clientError ? status : 500 }, "Request failed");
  if (res.headersSent) {
    res.end();
    return;
  }
  res.status(clientError ? status : 500).json({ error: clientError ? "Invalid request" : "Internal server error" });
});
// نهاية معالجة الأخطاء

export default app;
