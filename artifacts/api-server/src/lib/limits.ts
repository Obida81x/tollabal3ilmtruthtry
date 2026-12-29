import { createHmac, randomInt } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db, authLimitsTable } from "@workspace/db";
import type { Response } from "express";

// بداية حدود المحاولات المشتركة بين عمليات الخادم. لا نخزّن معرّف العضو بنص واضح.
export const maxCodeAttempts = 5;
function key(scope: string, identity: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("Missing session configuration");
  return createHmac("sha256", secret)
    .update(JSON.stringify(["limits", scope, identity]))
    .digest("hex");
}

// تعليمة واحدة تحجز المحاولة قبل التحقق، فلا تتجاوز الطلبات المتزامنة السقف.
export async function allow(
  scope: string,
  identity: string,
  limit: number,
  seconds = 900,
) {
  const bucket = key(scope, identity);
  const result = await db.execute(sql`
    INSERT INTO auth_limits (bucket, attempts, expires_at)
    VALUES (${bucket}, 1, now() + ${seconds}::integer * interval '1 second')
    ON CONFLICT (bucket) DO UPDATE SET
      attempts = CASE WHEN auth_limits.expires_at <= now() THEN 1 ELSE auth_limits.attempts + 1 END,
      expires_at = CASE WHEN auth_limits.expires_at <= now() THEN excluded.expires_at ELSE auth_limits.expires_at END
    WHERE auth_limits.expires_at <= now() OR auth_limits.attempts < ${limit}
    RETURNING attempts
  `);
  // تنظيف محدود للعدادات المنتهية دون الحاجة إلى خدمة مجدولة مدفوعة.
  if (randomInt(100) === 0) {
    await db.execute(sql`DELETE FROM auth_limits WHERE bucket IN
      (SELECT bucket FROM auth_limits WHERE expires_at <= now() ORDER BY expires_at LIMIT 500)`);
  }
  return result.rows.length === 1;
}

export async function clearLoginAttempts(username: string) {
  await db
    .delete(authLimitsTable)
    .where(eq(authLimitsTable.bucket, key("login", username)));
}

export function tooMany(res: Response) {
  res.status(429).json({ error: "Too many attempts. Please try again later." });
}
// نهاية حدود المحاولات
