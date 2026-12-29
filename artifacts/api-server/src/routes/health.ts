import { Router } from "express";
import { pool, db, usersTable } from "@workspace/db";
import { healthCheck } from "./health-check-snippet";
import { requireUser } from "../lib/auth";
import { eq } from "drizzle-orm";

const router = Router();

// بداية فحوص الخدمة: يعيد المجمع الاتصال تلقائياً حتى عند فشل الاستعلام.
router.get("/healthz", healthCheck());
router.get(
  "/healthz/db",
  healthCheck(() => pool.query("SELECT id FROM direct_messages LIMIT 0")),
);

// فحص الجداول للمشرف الرئيسي فقط. لا نسحب سجلات الأعضاء أو نعيد أسماء الجداول.
router.get(
  "/healthz/tables",
  requireUser,
  async (req, res, next) => {
    const [viewer] = await db
      .select({ main: usersTable.isMainAdmin, active: usersTable.isActive })
      .from(usersTable)
      .where(eq(usersTable.id, req.userId!))
      .limit(1);
    if (!viewer?.main || !viewer.active) {
      res.status(403).json({ error: "Access denied" });
      return;
    }
    next();
  },
  healthCheck(() =>
    pool.query("SELECT 1 FROM users, posts, books, meetings, stories LIMIT 0"),
  ),
);
// نهاية فحوص الخدمة

export default router;
