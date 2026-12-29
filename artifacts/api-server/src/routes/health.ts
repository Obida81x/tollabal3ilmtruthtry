import { checkPush } from "../lib/push";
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

// اختبار مسار قراءة التعليقات دون سحب أي محتوى أو أسماء.
router.get("/healthz/comments", healthCheck(() => pool.query(
  "SELECT c.id,c.post_id,c.user_id,c.content,c.created_at,u.display_name FROM post_comments c JOIN users u ON u.id=c.user_id LIMIT 0"
)));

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

router.get("/healthz/launch",healthCheck(()=>pool.query("SELECT 1 FROM member_blocks,saved_posts,community_cases,member_preferences,site_counts LIMIT 0")));
router.get("/healthz/social",healthCheck(()=>pool.query("SELECT s.audio_url,d.asset_id,c.asset_id FROM stories s,direct_messages d,chat_messages c,pinned_groups,story_views,room_assets LIMIT 0")));
// التأكد من بنية الاشتراكات وصلاحية الإرسال دون إظهار أسماء الأجهزة أو رموزها.
router.get("/healthz/devices", healthCheck(() => pool.query("SELECT p.session_id,p.device_token FROM mobile_push p JOIN user_tokens s ON s.id=p.session_id LIMIT 0")));
router.get("/healthz/push", healthCheck(checkPush));
export default router;
