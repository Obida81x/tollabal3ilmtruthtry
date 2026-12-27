import { Router, type IRouter } from "express";
import crypto from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import {
  db,
  usersTable,
  userTokensTable,
  passwordResetsTable,
  emailChangesTable,
} from "@workspace/db";
import {
  RegisterBody,
  LoginBody,
  ForgotPasswordBody,
  ResetPasswordBody,
} from "@workspace/api-zod";
import { hashPassword, verifyPassword, generateToken, hashToken, getUserId } from "../lib/auth";
import { serializeOwnUser } from "../lib/serializers";
import { sendEmail, isEmailConfigured } from "../lib/email";
import { lockEmail, emailChangeRouter } from "./email-change";

const TOKEN_TTL_DAYS = 90;

async function createUserToken(userId: number): Promise<string> {
  const token = generateToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(userTokensTable).values({ userId, tokenHash, expiresAt });
  return token;
}

const router: IRouter = Router();

const RESET_CODE_TTL_MINUTES = 30;

function hashResetCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

function generateResetCode(): string {
  // 6-digit numeric code, e.g. "048217"
  const n = crypto.randomInt(0, 1_000_000);
  return n.toString().padStart(6, "0");
}

// بداية إرسال رموز كلمة المرور: نلغي السجل المحدد فقط إذا فشل الإرسال.
async function sendPasswordCode(
  userId: number, code: string, expiresAt: Date, to: string, subject: string, text: string,
) {
  const [pending] = await db.insert(passwordResetsTable)
    .values({ userId, codeHash: hashResetCode(code), expiresAt })
    .returning({ id: passwordResetsTable.id });
  const result = await sendEmail({ to, subject, text });
  if (!result.delivered) {
    await db.update(passwordResetsTable).set({ consumedAt: new Date() })
      .where(eq(passwordResetsTable.id, pending.id));
  }
  return result;
}
// نهاية إرسال رموز كلمة المرور

router.post("/auth/register", async (req, res): Promise<void> => {
  const parsed = RegisterBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { username, displayName, password, gender, country, bio, email } =
    parsed.data;

  const normalized = username.trim().toLowerCase();
  if (!/^[a-z0-9_]+$/.test(normalized)) {
    res.status(400).json({
      error: "Username may only contain lowercase letters, numbers, underscores",
    });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.username, normalized))
    .limit(1);
  if (existing.length > 0) {
    res.status(409).json({ error: "Username is already taken" });
    return;
  }

  // بداية الحجز: التسجيل وتأكيد تغيير البريد يتشاركان القفل لنفس العنوان.
  const { hash, salt } = hashPassword(password);
  const user = await db.transaction(async (tx) => {
    if (!(await lockEmail(tx, normalizedEmail))) return null;
    const [created] = await tx.insert(usersTable).values({
      username: normalized,
      displayName,
      email: normalizedEmail,
      gender,
      country: country ?? null,
      bio: bio ?? null,
      passwordHash: hash,
      passwordSalt: salt,
    }).returning();
    return created;
  });
  if (user === null) {
    res.status(409).json({ error: "An account with this email already exists" });
    return;
  }
  // نهاية حجز البريد

  if (!user) {
    res.status(500).json({ error: "Failed to create account" });
    return;
  }

  req.session.userId = user.id;
  const token = await createUserToken(user.id);
  res.status(201).json({ ...serializeOwnUser(user), token });
});

router.post("/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const username = parsed.data.username.trim().toLowerCase();
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.username, username))
    .limit(1);

  if (!user) {
    res.status(401).json({ error: "Invalid username or password" });
    return;
  }
  if (!user.isActive) {
    res.status(403).json({ error: "This account has been deactivated." });
    return;
  }
  const ok = verifyPassword(parsed.data.password, user.passwordHash, user.passwordSalt);
  if (!ok) {
    res.status(401).json({ error: "Invalid username or password" });
    return;
  }
  req.session.userId = user.id;
  // rememberMe=false → session cookie (cleared on browser close)
  const rememberMe = (req.body as { rememberMe?: boolean }).rememberMe;
  if (rememberMe === false) {
    (req.session.cookie as Record<string, unknown>).maxAge = undefined;
    (req.session.cookie as Record<string, unknown>).expires = undefined;
  }
  const token = await createUserToken(user.id);
  res.json({ ...serializeOwnUser(user), token });
});

router.post("/auth/logout", async (req, res): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const tokenHash = hashToken(token);
      await db.delete(userTokensTable).where(eq(userTokensTable.tokenHash, tokenHash)).catch(() => {});
    }
  }
  req.session.destroy(() => {
    res.clearCookie("sid");
    res.status(204).end();
  });
});

router.get("/auth/me", async (req, res): Promise<void> => {
  const userId = getUserId(req);
  if (!userId) {
    res.json({ user: null });
    return;
  }
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);
  if (!user) {
    res.json({ user: null });
    return;
  }
  res.json({ user: serializeOwnUser(user) });
});

router.post("/auth/forgot-password", async (req, res): Promise<void> => {
  const parsed = ForgotPasswordBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, normalizedEmail))
    .limit(1);

  // Always respond the same to avoid leaking whether an email is registered.
  const genericResponse = {
    ok: true,
    emailConfigured: isEmailConfigured(),
  };

  if (!user || !user.isActive) {
    res.json(genericResponse);
    return;
  }

  const code = generateResetCode();
  const expiresAt = new Date(Date.now() + RESET_CODE_TTL_MINUTES * 60_000);

  const body =
    `Assalamu alaykum ${user.displayName},\n\n` +
    `Your password reset code for Students of Islamic Law is:\n\n` +
    `    ${code}\n\n` +
    `This code is valid for ${RESET_CODE_TTL_MINUTES} minutes. ` +
    `If you did not request a reset, you may safely ignore this email.\n`;

  await sendPasswordCode(user.id, code, expiresAt, normalizedEmail, "Password reset code", body);

  // لا نكشف وجود الحساب أو نتيجة التسليم في رد الاستعادة.
  res.json(genericResponse);
});

router.post("/auth/reset-password", async (req, res): Promise<void> => {
  const parsed = ResetPasswordBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, normalizedEmail))
    .limit(1);
  if (!user) {
    res.status(400).json({ error: "Invalid code or email." });
    return;
  }

  const codeHash = hashResetCode(parsed.data.code.trim());
  const now = new Date();
  const [resetRow] = await db
    .select()
    .from(passwordResetsTable)
    .where(
      and(
        eq(passwordResetsTable.userId, user.id),
        eq(passwordResetsTable.codeHash, codeHash),
        gt(passwordResetsTable.expiresAt, now),
        isNull(passwordResetsTable.consumedAt),
      ),
    )
    .limit(1);

  if (!resetRow) {
    res.status(400).json({ error: "Invalid or expired code." });
    return;
  }

  const { hash, salt } = hashPassword(parsed.data.newPassword);
  await db
    .update(usersTable)
    .set({ passwordHash: hash, passwordSalt: salt })
    .where(eq(usersTable.id, user.id));
  await db
    .update(passwordResetsTable)
    .set({ consumedAt: now })
    .where(eq(passwordResetsTable.id, resetRow.id));

  // Sign the user in after a successful reset
  req.session.userId = user.id;
  const token = await createUserToken(user.id);
  res.json({ ok: true, token });
});

// ─── Password Change (authenticated — sends OTP to own email) ────────────────

router.post("/auth/request-password-change", async (req, res): Promise<void> => {
  const userId = req.session.userId;
  if (!userId) { res.status(401).json({ error: "Login required" }); return; }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!user?.email || !user.isActive) { res.status(403).json({ error: "Account not found" }); return; }

  const code = generateResetCode();
  const expiresAt = new Date(Date.now() + RESET_CODE_TTL_MINUTES * 60_000);

  const body =
    `Assalamu alaykum ${user.displayName},\n\n` +
    `Your password change verification code is:\n\n    ${code}\n\n` +
    `This code is valid for ${RESET_CODE_TTL_MINUTES} minutes.\n` +
    `If you did not request this, please ignore this email.\n`;

  const result = await sendPasswordCode(user.id, code, expiresAt, user.email, "Password change code", body);
  if (!result.delivered) {
    res.status(503).json({ error: "Email delivery unavailable." });
    return;
  }

  res.json({ ok: true, emailConfigured: isEmailConfigured() });
});

router.post("/auth/confirm-password-change", async (req, res): Promise<void> => {
  const userId = req.session.userId;
  if (!userId) { res.status(401).json({ error: "Login required" }); return; }

  const { code, newPassword } = req.body ?? {};
  if (typeof code !== "string" || !code.trim()) { res.status(400).json({ error: "code is required" }); return; }
  if (typeof newPassword !== "string" || newPassword.length < 8) { res.status(400).json({ error: "newPassword must be at least 8 characters" }); return; }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!user) { res.status(404).json({ error: "Account not found" }); return; }

  const codeHash = hashResetCode(code.trim());
  const now = new Date();
  const [resetRow] = await db
    .select()
    .from(passwordResetsTable)
    .where(and(eq(passwordResetsTable.userId, userId), eq(passwordResetsTable.codeHash, codeHash), gt(passwordResetsTable.expiresAt, now), isNull(passwordResetsTable.consumedAt)))
    .limit(1);

  if (!resetRow) { res.status(400).json({ error: "Invalid or expired code." }); return; }

  const { hash, salt } = hashPassword(newPassword);
  await db.update(usersTable).set({ passwordHash: hash, passwordSalt: salt }).where(eq(usersTable.id, userId));
  await db.update(passwordResetsTable).set({ consumedAt: now }).where(eq(passwordResetsTable.id, resetRow.id));

  res.json({ ok: true });
});

// بداية مسار تغيير البريد الموحّد ونهايته داخل الملف المخصص له.
router.use(emailChangeRouter);

export default router;
