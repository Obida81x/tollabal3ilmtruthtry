import { insertOne, run } from "@workspace/db";
import { Router } from "express";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, emailChangesTable, usersTable } from "@workspace/db";
import { getUserId, requireUser, verifyPassword } from "../lib/auth";
import { sendEmail } from "../lib/email";
import { allow, maxCodeAttempts, tooMany } from "../lib/limits";

// بداية سياسة التحقق: لا نحتاج إلى أعمدة جديدة لحفظ الرمزين.
export const emailChangeRouter = Router();
const lifetime = 10 * 60_000;
const resendDelay = 60_000;
const requestBody = z.object({
  newEmail: z.string().trim().toLowerCase().max(254).email(),
  currentPassword: z.string().min(1).max(1024),
});
const digits = z
  .string()
  .trim()
  .transform((v) => v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15)))
  .pipe(z.string().regex(/^[0-9]{6}$/));
const confirmation = z.object({ code: digits, newCode: digits });
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// يحجز العنوان حتى نهاية المعاملة ويعيد هل ما زال متاحاً.
export async function lockEmail(tx: Transaction, email: string) {
  await run(tx,
    sql`INSERT INTO email_locks(bucket) VALUES(CRC32(${email}) % 1024) ON DUPLICATE KEY UPDATE bucket=email_locks.bucket`,
  );
  const [owner] = await tx
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1).for("update");
  return !owner;
}

// نربط الرمزين بالحساب والعنوانين، ولا نحفظ قيمتهما الصريحة.
function digest(
  id: number,
  from: string,
  to: string,
  code: string,
  newCode: string,
) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("Missing session configuration");
  return createHmac("sha256", secret)
    .update(JSON.stringify(["email-change-v1", id, from, to, code, newCode]))
    .digest("hex");
}

function generateCode() {
  return randomInt(1_000_000).toString().padStart(6, "0");
}
// نهاية سياسة التحقق

// بداية الطلب: نتحقق من كلمة المرور قبل إرسال أي رسالة.
emailChangeRouter.post(
  "/auth/email-change/request",
  requireUser,
  async (req, res) => {
    const id = getUserId(req)!;
    const input = requestBody.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({ error: "Invalid email or password." });
      return;
    }
    const { newEmail, currentPassword } = input.data;
    if (!(await allow("email-password", String(id), 8))) return tooMany(res);
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, id))
      .limit(1);
    if (
      !user?.email ||
      !user.isActive ||
      !verifyPassword(currentPassword, user.passwordHash, user.passwordSalt)
    ) {
      res.status(403).json({ error: "Cannot verify account." });
      return;
    }
    const from = user.email;
    const code = generateCode();
    let newCode = generateCode();
    while (newCode === code) newCode = generateCode();

    // قفل صف الحساب يمنع إصدار طلبين متزامنين لنفس العضو.
    const pending = await db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(usersTable)
        .where(eq(usersTable.id, id))
        .for("update");
      if (
        !current?.isActive ||
        current.email !== from ||
        current.passwordHash !== user.passwordHash
      )
        return null;
      const [last] = await tx
        .select()
        .from(emailChangesTable)
        .where(eq(emailChangesTable.userId, id))
        .orderBy(desc(emailChangesTable.id))
        .limit(1);
      if (last && Date.now() - last.createdAt.getTime() < resendDelay)
        return "wait";
      if (!(await lockEmail(tx, newEmail))) return null;
      await tx
        .update(emailChangesTable)
        .set({ consumedAt: new Date() })
        .where(
          and(
            eq(emailChangesTable.userId, id),
            isNull(emailChangesTable.consumedAt),
          ),
        );
      const [row] = await insertOne(tx,emailChangesTable,{
          userId: id,
          newEmail,
          codeHash: digest(id, from, newEmail, code, newCode),
          expiresAt: new Date(Date.now() + lifetime),
        });
      return row;
    });
    if (pending === "wait") {
      res
        .status(429)
        .json({ error: "Wait one minute before requesting more codes." });
      return;
    }
    if (!pending) {
      res.status(409).json({ error: "Email change unavailable." });
      return;
    }

    // لا نحتفظ بقفل قاعدة البيانات أثناء اتصال البريد. نلغي الطلب إذا فشل أي إرسال.
    const deliver = (to: string, value: string) =>
      sendEmail({
        to,
        subject:
          to === from
            ? "رمز البريد الحالي | مجتمع طلبة العلم"
            : "رمز البريد الجديد | مجتمع طلبة العلم",
        text: `رمز البريد ${to === from ? "الحالي" : "الجديد"} هو ${value}. صلاحيته عشر دقائق. لا تشاركه مع أحد. إذا لم تطلب التغيير فتجاهل الرسالة.`,
      });
    const [first, second] = await Promise.all([
      deliver(from, code),
      deliver(newEmail, newCode),
    ]);
    if (!first.delivered || !second.delivered) {
      await db
        .update(emailChangesTable)
        .set({ consumedAt: new Date() })
        .where(eq(emailChangesTable.id, pending.id));
      res
        .status(503)
        .json({
          error: "Email delivery unavailable.",
          failed:
            !first.delivered && !second.delivered
              ? "both"
              : !first.delivered
                ? "current"
                : "new",
        });
      return;
    }
    res.json({ ok: true });
  },
);
// نهاية طلب تغيير البريد

// بداية التأكيد: نستخدم أحدث طلب مرة واحدة ونغير البريد في المعاملة نفسها.
emailChangeRouter.post(
  "/auth/email-change/confirm",
  requireUser,
  async (req, res) => {
    const id = getUserId(req)!;
    const input = confirmation.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({ error: "Two six-digit codes are required." });
      return;
    }
    const changed = await db.transaction(async (tx) => {
      const [user] = await tx
        .select()
        .from(usersTable)
        .where(eq(usersTable.id, id))
        .for("update");
      if (!user?.isActive || !user.email) return false;
      const [row] = await tx
        .select()
        .from(emailChangesTable)
        .where(eq(emailChangesTable.userId, id))
        .orderBy(desc(emailChangesTable.id))
        .limit(1);
      if (
        !row ||
        row.consumedAt ||
        row.attempts >= maxCodeAttempts ||
        row.expiresAt.getTime() <= Date.now()
      )
        return false;
      const expected = digest(
        id,
        user.email,
        row.newEmail,
        input.data.code,
        input.data.newCode,
      );
      if (
        row.codeHash.length !== expected.length ||
        !timingSafeEqual(Buffer.from(row.codeHash), Buffer.from(expected))
      ) {
        // نحتسب كل زوج خاطئ مرة واحدة ونلغي الطلب عند بلوغ السقف.
        const attempts = row.attempts + 1;
        await tx
          .update(emailChangesTable)
          .set({
            attempts,
            consumedAt: attempts >= maxCodeAttempts ? new Date() : null,
          })
          .where(eq(emailChangesTable.id, row.id));
        return false;
      }
      if (!(await lockEmail(tx, row.newEmail))) return false;
      await tx
        .update(emailChangesTable)
        .set({ consumedAt: new Date() })
        .where(eq(emailChangesTable.id, row.id));
      await tx
        .update(usersTable)
        .set({ email: row.newEmail })
        .where(eq(usersTable.id, id));
      return true;
    });
    if (!changed) {
      res
        .status(400)
        .json({ error: "Invalid or expired verification request." });
      return;
    }
    res.json({ ok: true });
  },
);
// نهاية التأكيد
