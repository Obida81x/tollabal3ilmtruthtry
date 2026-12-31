import { duplicate } from "@workspace/db";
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
// قبول قراءة الطلبات القديمة، واشتراط السبب للقرارات الجديدة.
const reasonSchema = z
  .string()
  .trim()
  .min(10)
  .max(1000)
  .refine((s) => /\p{L}/u.test(s));
function readRequest(value: string) {
  if (value === "male" || value === "female")
    return { target: value, reason: "" };
  const parsed = z
    .object({ target: z.enum(["male", "female"]), reason: reasonSchema })
    .safeParse(JSON.parse(value));
  return parsed.success ? parsed.data : null;
}
router.post("/profile/gender-request", requireUser, async (req, res) => {
  const gender = req.body?.gender;
  const reason = reasonSchema.safeParse(req.body?.reason);
  if (!reason.success || (gender !== "male" && gender !== "female")) {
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
  const saved = await db.transaction(async (tx) => {
    const key = "gender:" + me.id;
    // السماح باستبدال الطلب القديم غير المبرر برقم طلب جديد.
    await tx
      .delete(settings)
      .where(and(eq(settings.key, key), eq(settings.value, gender)));
    return tx
      .insert(settings)
      .values({
        key,
        value: JSON.stringify({ target: gender, reason: reason.data }),
      }).then(()=>[true]).catch((error:unknown)=>{if(duplicate(error))return [];throw error});
  });
  if (!saved.length) {
    res.sendStatus(409);
    return;
  }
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
    .onDuplicateKeyUpdate({
      set: { value, updatedAt: new Date() },
    });
  res.json(data.data);
});
router.get("/management/gender", async (_req, res) => {
  const requests = await db
    .select({
      id: users.id,
      username: users.username,
      gender: users.gender,
      target: settings.value,
      request: settings.id,
    })
    .from(settings)
    .innerJoin(users, sql`${settings.key} = concat('gender:',${users.id})`)
    .where(like(settings.key, "gender:%"));
  res
    .set("Cache-Control", "no-store")
    .json(requests.map((r) => ({ ...r, ...readRequest(r.target) })));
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
      .select().from(settings)
      .where(
        and(
          eq(settings.key, "gender:" + id),
          eq(settings.id, request),
          approve ? sql`${settings.value} NOT IN ('male','female')` : undefined,
        ),
      )
      .for("update");
    if (!row) return false;
    await tx.delete(settings).where(eq(settings.id,row.id));
    const data = readRequest(row.value);
    if (approve) {
      if (!data?.reason) return false;
      await tx
        .update(users)
        .set({ gender: data.target })
        .where(eq(users.id, id));
      await revokeAll(tx, id);
    }
    return true;
  });
  res.status(ok ? 200 : 409).json({ ok });
});
// نهاية المراجعة. القرار يستهلك الطلب مرة واحدة ويسحب الجلسات عند تغيير القسم.
export default router;
