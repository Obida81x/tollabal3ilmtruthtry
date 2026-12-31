import { run } from "@workspace/db";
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
  const allowed=await db.transaction(async tx=>{
    await run(tx,sql`INSERT INTO auth_limits(bucket,attempts,expires_at) VALUES(${bucket},1,DATE_ADD(NOW(3),INTERVAL ${seconds} SECOND))
    ON DUPLICATE KEY UPDATE attempts=IF(expires_at<=NOW(3),1,LEAST(attempts+1,${limit+1})),
    expires_at=IF(expires_at<=NOW(3),DATE_ADD(NOW(3),INTERVAL ${seconds} SECOND),expires_at)`);
    const {rows}=await run(tx,sql`SELECT attempts FROM auth_limits WHERE bucket=${bucket} FOR UPDATE`);
    return Number(rows[0]?.attempts)<=limit;
  });
  // تنظيف محدود للعدادات المنتهية دون الحاجة إلى خدمة مجدولة مدفوعة.
  if (randomInt(100) === 0) {
    await run(db,sql`DELETE FROM auth_limits WHERE expires_at <= now() ORDER BY expires_at LIMIT 500`);
  }
  return allowed;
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
