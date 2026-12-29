import type { Request, Response, NextFunction } from "express";
import { and, eq, gt, isNull } from "drizzle-orm";
import {
  db,
  usersTable,
  userTokensTable,
  emailChangesTable,
  passwordResetsTable,
  type User,
} from "@workspace/db";
import { hashToken, generateToken } from "./auth";

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// بداية إدارة الجلسات: الجلسة والرمز لنفس الجهاز يعتمدان على سجل واحد قابل للإلغاء.
export async function startSession(
  req: Request,
  user: User,
  remember: boolean,
) {
  const token = generateToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + (remember ? 90 * 24 : 12) * 3600_000);
  await new Promise<void>((resolve, reject) =>
    req.session.regenerate((err) => (err ? reject(err) : resolve())),
  );
  const created = await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, user.id))
      .for("update");
    // نعيد التحقق بعد القفل كي لا ينجح دخول بدأ قبل تغيير كلمة المرور.
    if (!current?.isActive || current.passwordHash !== user.passwordHash)
      return false;
    await tx
      .insert(userTokensTable)
      .values({ userId: user.id, tokenHash, expiresAt });
    return true;
  });
  if (!created) return null;
  req.session.userId = user.id;
  req.session.tokenHash = tokenHash;
  if (!remember) req.session.cookie.expires = null;
  return token;
}

export function clearSession(req: Request, res: Response) {
  res.clearCookie("sid");
  return new Promise<void>((resolve, reject) =>
    req.session.destroy((err) => (err ? reject(err) : resolve())),
  );
}

// لا نعتمد على معرّف الجلسة وحده. نتحقق من صلاحية الرمز ونشاط صاحبه في كل طلب.
export async function identify(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const header = req.headers.authorization;
  const hash =
    header === undefined
      ? req.session.tokenHash
      : /^Bearer [^\s]+$/i.test(header)
        ? hashToken(header.slice(7))
        : undefined;
  if (hash) {
    const [row] = await db
      .select({ id: usersTable.id })
      .from(userTokensTable)
      .innerJoin(usersTable, eq(usersTable.id, userTokensTable.userId))
      .where(
        and(
          eq(userTokensTable.tokenHash, hash),
          gt(userTokensTable.expiresAt, new Date()),
          eq(usersTable.isActive, true),
        ),
      )
      .limit(1);
    if (row) {
      req.userId = row.id;
      req.authHash = hash;
    }
  }
  next();
}

// يُستدعى بعد قفل صف المستخدم، داخل معاملة تغيير كلمة المرور أو التعطيل أو الخروج الشامل.
export async function revokeAll(tx: Transaction, userId: number) {
  await tx.delete(userTokensTable).where(eq(userTokensTable.userId, userId));
  const consumedAt = new Date();
  await tx
    .update(passwordResetsTable)
    .set({ consumedAt })
    .where(
      and(
        eq(passwordResetsTable.userId, userId),
        isNull(passwordResetsTable.consumedAt),
      ),
    );
  await tx
    .update(emailChangesTable)
    .set({ consumedAt })
    .where(
      and(
        eq(emailChangesTable.userId, userId),
        isNull(emailChangesTable.consumedAt),
      ),
    );
}
// نهاية إدارة الجلسات
