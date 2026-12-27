import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db, usersTable, passwordResetsTable, type User } from "@workspace/db";
import { hashPassword } from "./auth";
import { maxCodeAttempts } from "./limits";
import { revokeAll } from "./sessions";
import { sendEmail } from "./email";

// بداية رموز كلمة المرور: نفصل الاستعادة عن التغيير ونربط كل رمز بالعنوان الحالي.
type Purpose = "reset" | "change";
function fingerprint(user: User, purpose: Purpose, code: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("Missing session configuration");
  return createHmac("sha256", secret)
    .update(JSON.stringify(["password-v2", purpose, user.id, user.email, code]))
    .digest("hex");
}

export async function issueCode(user: User, purpose: Purpose) {
  if (!user.email || !user.isActive) return false;
  const code = randomInt(1_000_000).toString().padStart(6, "0");
  const pending = await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, user.id))
      .for("update");
    if (
      !current?.isActive ||
      current.email !== user.email ||
      current.passwordHash !== user.passwordHash
    )
      return;
    // لا نقبل إلا أحدث طلب، ولا نرسل البريد أثناء حجز القفل.
    await tx
      .update(passwordResetsTable)
      .set({ consumedAt: new Date() })
      .where(
        and(
          eq(passwordResetsTable.userId, user.id),
          isNull(passwordResetsTable.consumedAt),
        ),
      );
    const [row] = await tx
      .insert(passwordResetsTable)
      .values({
        userId: user.id,
        codeHash: fingerprint(user, purpose, code),
        expiresAt: new Date(Date.now() + 600_000),
      })
      .returning({ id: passwordResetsTable.id });
    return row;
  });
  if (!pending) return false;
  const result = await sendEmail({
    to: user.email,
    subject: purpose === "reset" ? "استعادة كلمة المرور" : "تغيير كلمة المرور",
    text: `رمز طلبة العلم هو ${code}. صلاحيته عشر دقائق. لا تشاركه مع أحد. إذا لم تطلبه فتجاهل الرسالة.`,
  });
  if (!result.delivered) {
    await db
      .update(passwordResetsTable)
      .set({ consumedAt: new Date() })
      .where(eq(passwordResetsTable.id, pending.id));
  }
  return result.delivered;
}

// نسلسل التحقق على صف الحساب حتى لا ينجح طلبان بالرمز نفسه.
export async function replacePassword(
  userId: number,
  purpose: Purpose,
  code: string,
  password: string,
  email?: string,
) {
  return db.transaction(async (tx) => {
    const [user] = await tx
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .for("update");
    if (
      !user?.isActive ||
      !user.email ||
      (purpose === "reset" && user.email !== email)
    )
      return false;
    const [row] = await tx
      .select()
      .from(passwordResetsTable)
      .where(eq(passwordResetsTable.userId, userId))
      .orderBy(desc(passwordResetsTable.id))
      .limit(1);
    if (
      !row ||
      row.consumedAt ||
      row.expiresAt.getTime() <= Date.now() ||
      row.attempts >= maxCodeAttempts
    )
      return false;
    const expected = Buffer.from(fingerprint(user, purpose, code));
    const saved = Buffer.from(row.codeHash);
    if (saved.length !== expected.length || !timingSafeEqual(saved, expected)) {
      const attempts = row.attempts + 1;
      await tx
        .update(passwordResetsTable)
        .set({
          attempts,
          consumedAt: attempts >= maxCodeAttempts ? new Date() : null,
        })
        .where(eq(passwordResetsTable.id, row.id));
      return false;
    }
    // تغيير كلمة المرور وإلغاء كل الجلسات والرموز عملية واحدة تُلغى كاملة عند الفشل.
    const { hash, salt } = hashPassword(password);
    await tx
      .update(usersTable)
      .set({ passwordHash: hash, passwordSalt: salt })
      .where(eq(usersTable.id, userId));
    await revokeAll(tx, userId);
    return true;
  });
}
// نهاية رموز كلمة المرور
