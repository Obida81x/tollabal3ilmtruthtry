import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, usersTable, postsTable, meetingsTable } from "@workspace/db";
import {
  AdminSetAdminBody,
  AdminSetAdminParams,
  AdminSetActiveBody,
  AdminSetActiveParams,
  AdminDeletePostParams,
  AdminDeleteMeetingParams,
} from "@workspace/api-zod";
import { requireUser, getUserId } from "../lib/auth";
import { revokeAll } from "../lib/sessions";
import { serializeUser } from "../lib/serializers";

const router: IRouter = Router();

// بداية إدارة الصلاحيات: نقرأ الدور الفعلي للحساب من قاعدة البيانات.
async function loadCurrentAdmin(req: Parameters<typeof requireUser>[0]) {
  const userId = getUserId(req);
  if (!userId) return null;
  const [u] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);
  if (!u || !u.isActive || !u.isAdmin) return null;
  return u;
}

// انتهى دعم بوابة كلمة المرور المشتركة. التعيين محصور بالمشرف الرئيسي.
router.get("/admin/users", requireUser, async (req, res): Promise<void> => {
  const me = await loadCurrentAdmin(req);
  if (!me) {
    res.status(403).json({ error: "Admin access required." });
    return;
  }
  const rows = await db
    .select()
    .from(usersTable)
    .orderBy(desc(usersTable.createdAt));
  res.json(rows.map(serializeUser));
});

router.post(
  "/admin/users/:id/admin",
  requireUser,
  async (req, res): Promise<void> => {
    const me = await loadCurrentAdmin(req);
    if (!me) {
      res.status(403).json({ error: "Admin access required." });
      return;
    }
    if (!me.isMainAdmin) {
      res.status(403).json({
        error: "Only the main administrator can grant or revoke admin role.",
      });
      return;
    }
    const params = AdminSetAdminParams.safeParse(req.params);
    const body = AdminSetAdminBody.safeParse(req.body);
    if (!params.success || !body.success) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }
    const targetId = params.data.id;
    if (targetId === me.id) {
      res.status(400).json({ error: "You cannot change your own admin role." });
      return;
    }
    const [target] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, targetId))
      .limit(1);
    if (!target) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    if (target.isMainAdmin) {
      res.status(400).json({
        error: "The main administrator's role cannot be changed.",
      });
      return;
    }
    // لا تنتقل صلاحية جديدة إلى جلسة قديمة، وعلى صاحب الحساب تسجيل الدخول مجدداً.
    const updated = await db.transaction(async (tx) => {
      const [changed] = await tx
        .update(usersTable)
        .set({ isAdmin: body.data.value })
        .where(
          and(eq(usersTable.id, targetId), eq(usersTable.isMainAdmin, false)),
        )
        .returning();
      if (changed) await revokeAll(tx, targetId);
      return changed;
    });
    if (!updated) {
      res.sendStatus(409);
      return;
    }
    res.json(serializeUser(updated));
  },
);

router.post(
  "/admin/users/:id/active",
  requireUser,
  async (req, res): Promise<void> => {
    const me = await loadCurrentAdmin(req);
    if (!me) {
      res.status(403).json({ error: "Admin access required." });
      return;
    }
    const params = AdminSetActiveParams.safeParse(req.params);
    const body = AdminSetActiveBody.safeParse(req.body);
    if (!params.success || !body.success) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }
    const targetId = params.data.id;
    if (targetId === me.id) {
      res
        .status(400)
        .json({ error: "You cannot change your own active status." });
      return;
    }
    const [target] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, targetId))
      .limit(1);
    if (!target) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    if (target.isMainAdmin) {
      res.status(400).json({
        error: "The main administrator cannot be deactivated.",
      });
      return;
    }
    if (target.isAdmin && !me.isMainAdmin) {
      res.status(403).json({
        error: "Only the main administrator can deactivate another admin.",
      });
      return;
    }
    // نعيد فرض قيود الدور داخل التحديث حتى لو تغيّر الحساب أثناء الطلب.
    const updated = await db.transaction(async (tx) => {
      const [changed] = await tx
        .update(usersTable)
        .set({ isActive: body.data.value })
        .where(
          and(
            eq(usersTable.id, targetId),
            eq(usersTable.isMainAdmin, false),
            me.isMainAdmin ? undefined : eq(usersTable.isAdmin, false),
          ),
        )
        .returning();
      if (changed && !changed.isActive) await revokeAll(tx, targetId);
      return changed;
    });
    if (!updated) {
      res.sendStatus(409);
      return;
    }
    res.json(serializeUser(updated));
  },
);

// نهاية إدارة الصلاحيات

router.delete(
  "/admin/posts/:id",
  requireUser,
  async (req, res): Promise<void> => {
    const me = await loadCurrentAdmin(req);
    if (!me) {
      res.status(403).json({ error: "Admin access required." });
      return;
    }
    const params = AdminDeletePostParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }
    await db.delete(postsTable).where(eq(postsTable.id, params.data.id));
    res.status(204).end();
  },
);

router.delete(
  "/admin/meetings/:id",
  requireUser,
  async (req, res): Promise<void> => {
    const me = await loadCurrentAdmin(req);
    if (!me) {
      res.status(403).json({ error: "Admin access required." });
      return;
    }
    const params = AdminDeleteMeetingParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }
    await db.delete(meetingsTable).where(eq(meetingsTable.id, params.data.id));
    res.status(204).end();
  },
);

export default router;
