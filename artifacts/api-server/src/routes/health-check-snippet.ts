import type { RequestHandler } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";

// بداية فحص الجاهزية: لا نكشف بيئة التشغيل أو رسالة مكتبة قاعدة البيانات.
export function healthCheck(check?: () => Promise<unknown>): RequestHandler {
  return async (_req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      await check?.();
      res.json(HealthCheckResponse.parse({ status: "ok" }));
    } catch {
      res.status(503).json({ status: "error" });
    }
  };
}
// نهاية فحص الجاهزية
