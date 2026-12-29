import { Router, type IRouter } from "express";
import { eq, asc } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import {
  ListUsersQueryParams,
  GetUserParams,
  UpdateMyProfileBody,
} from "@workspace/api-zod";
import { requireUser, getUserId } from "../lib/auth";
import { serializeOwnUser, serializeUser } from "../lib/serializers";

const router: IRouter = Router();

router.get(
  "/users",
  requireUser,
  async (req, res): Promise<void> => {
    const parsed = ListUsersQueryParams.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request data." });
      return;
    }
    const { gender } = parsed.data;
    const rows = await db
      .select()
      .from(usersTable)
      .where(gender ? eq(usersTable.gender, gender) : undefined)
      .orderBy(asc(usersTable.displayName));
    res.json(rows.map(serializeUser));
  },
);

router.patch(
  "/users/me",
  requireUser,
  async (req, res): Promise<void> => {
    const userId = getUserId(req);
    if (!userId) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    // بداية الفصل بين تعديل الملف وتغيير البريد: نرفض الطلب قبل حفظ أي حقل.
    if (Object.hasOwn(req.body ?? {}, "email")) {
      res.status(400).json({ error: "Use the verified email change flow." });
      return;
    }
    // نهاية حماية البريد
    const parsed = UpdateMyProfileBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request data." });
      return;
    }
    const update: Partial<typeof usersTable.$inferInsert> = {};
    if (parsed.data.displayName !== undefined) {
      update.displayName = parsed.data.displayName.trim();
    }
    if (parsed.data.country !== undefined) {
      update.country = parsed.data.country?.trim() || null;
    }
    if (parsed.data.bio !== undefined) {
      update.bio = parsed.data.bio?.trim() || null;
    }
    if (parsed.data.avatarUrl !== undefined) {
      update.avatarUrl = parsed.data.avatarUrl ?? null;
    }
    if (Object.keys(update).length === 0) {
      const [u] = await db
        .select()
        .from(usersTable)
        .where(eq(usersTable.id, userId))
        .limit(1);
      if (!u) {
        res.status(404).json({ error: "User not found" });
        return;
      }
      res.json(serializeOwnUser(u));
      return;
    }
    const [updated] = await db
      .update(usersTable)
      .set(update)
      .where(eq(usersTable.id, userId))
      .returning();
    if (!updated) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    res.json(serializeOwnUser(updated));
  },
);

router.get(
  "/users/:id",
  requireUser,
  async (req, res): Promise<void> => {
    const parsed = GetUserParams.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request data." });
      return;
    }
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, parsed.data.id))
      .limit(1);
    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    res.json(serializeUser(user));
  },
);

export default router;
