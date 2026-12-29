import { Router, type IRouter } from "express";
import { eq, asc, and, sql } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import {
  ListUsersQueryParams,
  GetUserParams,
  UpdateMyProfileBody,
} from "@workspace/api-zod";
import { requireUser, getUserId } from "../lib/auth";
import { serializeOwnUser, serializeUser } from "../lib/serializers";

const router: IRouter = Router();

router.get("/users", requireUser, async (req, res): Promise<void> => {
  const parsed = ListUsersQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request data." });
    return;
  }
  const { gender } = parsed.data;
  // لا نثق بالقسم أو بصلاحية الإشراف القادمين من واجهة البحث.
  res.set("Cache-Control", "private, no-store");
  const [viewer] = await db
    .select({
      gender: usersTable.gender,
      admin: usersTable.isAdmin,
      main: usersTable.isMainAdmin,
    })
    .from(usersTable)
    .where(and(eq(usersTable.id, req.userId!), eq(usersTable.isActive, true)));
  if (!viewer) {
    res.sendStatus(403);
    return;
  }
  const admin = viewer.admin || viewer.main;
  const term =
    typeof req.query.q === "string"
      ? req.query.q.trim().replace(/^@/, "").trim()
      : "";
  if (
    term.length > 100 ||
    (!admin &&
      (!term ||
        !["male", "female"].includes(viewer.gender) ||
        (gender && gender !== viewer.gender)))
  ) {
    res.json([]);
    return;
  }
  const section = admin ? gender : viewer.gender;
  const rows = await db
    .select()
    .from(usersTable)
    .where(
      and(
        section ? eq(usersTable.gender, section) : undefined,
        admin ? undefined : eq(usersTable.isActive, true),
        term
          ? sql`(strpos(lower(${usersTable.displayName}),lower(${term}))>0 OR strpos(lower(${usersTable.username}),lower(${term}))>0 OR strpos(lower(${usersTable.country}),lower(${term}))>0)`
          : undefined,
      ),
    )
    .orderBy(asc(usersTable.displayName), asc(usersTable.id))
    .limit(admin ? 2147483647 : 30);
  res.json(rows.map(serializeUser));
});

router.patch("/users/me", requireUser, async (req, res): Promise<void> => {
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
    const url = parsed.data.avatarUrl;
    if (
      url &&
      (!/^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\//.test(url) ||
        url.length > 2048)
    ) {
      res.status(400).json({ error: "ارفع صورة من جهازك" });
      return;
    }
    update.avatarUrl = url || null;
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
});

router.get("/users/:id", requireUser, async (req, res): Promise<void> => {
  res.set("Cache-Control", "private, no-store");
  const parsed = GetUserParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request data." });
    return;
  }
  const [user] = await db
    .select()
    .from(usersTable)
    // لا يسمح رابط الملف بتجاوز نطاق البحث.
    .where(and(eq(usersTable.id, parsed.data.id), sql`exists (
       select 1 from users viewer where viewer.id = ${req.userId!}
       and viewer.is_active and (viewer.is_admin or viewer.is_main_admin
         or (viewer.gender in ('male','female') and viewer.gender = ${usersTable.gender} and ${usersTable.isActive}))
    )`))
    .limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json(serializeUser(user));
});

export default router;
