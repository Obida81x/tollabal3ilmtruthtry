import { Router } from "express";
import {
  db,
  settingsTable as settings,
  usersTable as users,
} from "@workspace/db";
import { and, eq, like, sql } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "../lib/auth";
import { revokeAll } from "../lib/sessions";
import { allow, tooMany } from "../lib/limits";
const router = Router();
// بداية روابط المتاجر. لا تُقبل روابط تنفيذية أو بيانات دخول ضمن العنوان.
const storeList = z
  .array(
    z.object({
      name: z
        .string()
        .trim()
        .min(1)
        .max(50)
        .regex(/^[^\p{Cc}\p{Cf}]+$/u),
      url: z
        .string()
        .trim()
        .url()
        .max(1024)
        .refine((value) => {
          try {
            const u = new URL(value);
            return (
              u.protocol === "https:" &&
              !u.username &&
              !u.password &&
              u.hostname.includes(".")
            );
          } catch {
            return false;
          }
        }),
      enabled: z.boolean(),
    }),
  )
  .max(20);
const storeKey = "mobile:stores";
async function stores() {
  const [row] = await db
    .select()
    .from(settings)
    .where(eq(settings.key, storeKey));
  return row ? storeList.parse(JSON.parse(row.value)) : [];
}
router.get("/app/stores", async (_req, res) => {
  res.json((await stores()).filter((s) => s.enabled));
});
router.post("/profile/gender-request", requireUser, async (req, res) => {
  const gender = req.body?.gender;
  if (gender !== "male" && gender !== "female") {
    res.sendStatus(400);
    return;
  }
  if (!(await allow("gender", String(req.userId), 4, 3600)))
    return tooMany(res);
  const [me] = await db.select().from(users).where(eq(users.id, req.userId!));
  if (!me || me.gender === gender) {
    res.sendStatus(409);
    return;
  }
  await db
    .insert(settings)
    .values({ key: "gender:" + me.id, value: gender })
    .onConflictDoNothing();
  res.json({ ok: true });
});
// نهاية طلبات الأعضاء وبداية إعدادات المشرف الرئيسي
router.use("/management", requireUser, async (req, res, next) => {
  const [me] = await db.select().from(users).where(eq(users.id, req.userId!));
  if (!me?.isMainAdmin || !me.isAdmin || !me.isActive) {
    res.sendStatus(403);
    return;
  }
  next();
});
router.get("/management/stores", async (_req, res) => {
  res.json(await stores());
});
router.put("/management/stores", async (req, res) => {
  const data = storeList.safeParse(req.body);
  if (!data.success) {
    res.sendStatus(400);
    return;
  }
  const value = JSON.stringify(data.data);
  await db
    .insert(settings)
    .values({ key: storeKey, value })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value, updatedAt: new Date() },
    });
  res.json(data.data);
});
router.get("/management/gender", async (_req, res) => {
  res.json(
    await db
      .select({
        id: users.id,
        username: users.username,
        gender: users.gender,
        target: settings.value,
        request: settings.id,
      })
      .from(settings)
      .innerJoin(users, sql`${settings.key} = 'gender:' || ${users.id}::text`)
      .where(like(settings.key, "gender:%")),
  );
});
router.post("/management/gender", async (req, res) => {
  const result = z
    .object({
      id: z.number().int().positive(),
      request: z.number().int().positive(),
      approve: z.boolean(),
    })
    .safeParse(req.body);
  if (!result.success) {
    res.sendStatus(400);
    return;
  }
  const { id, request, approve } = result.data;
  if (id === req.userId && approve) {
    res.sendStatus(403);
    return;
  }
  const ok = await db.transaction(async (tx) => {
    const [row] = await tx
      .delete(settings)
      .where(and(eq(settings.key, "gender:" + id), eq(settings.id, request)))
      .returning();
    if (!row || !["male", "female"].includes(row.value)) return false;
    if (approve) {
      await tx.update(users).set({ gender: row.value }).where(eq(users.id, id));
      await revokeAll(tx, id);
    }
    return true;
  });
  res.status(ok ? 200 : 409).json({ ok });
});
// نهاية المراجعة. القرار يستهلك الطلب مرة واحدة ويسحب الجلسات عند تغيير القسم.
export default router;
