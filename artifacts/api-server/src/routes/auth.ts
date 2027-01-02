import { Router, type IRouter } from "express";

import { and, eq } from "drizzle-orm";
import { settingsTable, db, usersTable, userTokensTable } from "@workspace/db";
import {
  RegisterBody,
  LoginBody,
  ForgotPasswordBody,
  ResetPasswordBody,
} from "@workspace/api-zod";
import {
  hashPassword,
  verifyPassword,
  requireUser,
  getUserId,
} from "../lib/auth";
import { serializeOwnUser } from "../lib/serializers";
import { isEmailConfigured } from "../lib/email";
import { lockEmail, emailChangeRouter } from "./email-change";

import { issueCode, replacePassword } from "../lib/password-codes";
import { startSession, clearSession, revokeAll } from "../lib/sessions";
import { allow, clearLoginAttempts, tooMany } from "../lib/limits";

import { requestEnrollment, validEnrollment } from "../lib/enrollment";
const router: IRouter = Router();
router.post("/auth/register/code",requestEnrollment);

router.post("/auth/register", async (req, res): Promise<void> => {
  const parsed = RegisterBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request data." });
    return;
  }
  const { username, displayName, password, gender, country, bio, email } =
    parsed.data;

  const normalized = username.trim().toLowerCase();
  if (!/^[a-z0-9_]+$/.test(normalized)) {
    res.status(400).json({
      error:
        "Username may only contain lowercase letters, numbers, underscores",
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

  const pending=req.body?.linkGoogle===true?req.session.googleSignup:undefined
  if(req.body?.linkGoogle===true&&(!pending||req.userId||Date.now()-pending.time>600000||normalizedEmail!==pending.email)){
    res.status(410).json({error:"انتهت مهلة تسجيل Google. أعد المحاولة."});return
  }
  if (!(pending&&normalizedEmail.endsWith("@gmail.com"))&&!await validEnrollment(normalizedEmail,req.body)) {
    res.status(400).json({error:"رمز التحقق غير صحيح أو منتهي الصلاحية"});
    return;
  }
  // بداية الحجز: التسجيل وتأكيد تغيير البريد يتشاركان القفل لنفس العنوان.
  const { hash, salt } = hashPassword(password);
  const user = await db.transaction(async (tx) => {
    if (!(await lockEmail(tx, normalizedEmail))) return null;
    const [created] = await tx
      .insert(usersTable)
      .values({
        username: normalized,
        displayName,
        email: normalizedEmail,
        gender,
        country: country ?? null,
        bio: bio ?? null,
        passwordHash: hash,
        passwordSalt: salt,
      })
      .returning();
    if(pending&&created)await tx.insert(settingsTable).values({key:pending.key,value:String(created.id)})
    return created;
  });
  if (user === null) {
    res
      .status(409)
      .json({ error: "An account with this email already exists" });
    return;
  }
  // نهاية حجز البريد

  if (!user) {
    res.status(500).json({ error: "Failed to create account" });
    return;
  }

  const token = await startSession(req, user, true);
  if (!token) {
    res.sendStatus(401);
    return;
  }
  res.status(201).json({ ...serializeOwnUser(user), token });
});

// بداية الدخول: حد على مصدر الطلب وآخر للحساب، ورد موحد عند تعذر التحقق.
router.post("/auth/login", async (req, res) => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }
  // نقبل المعرّف أو البريد غير المكرّر. يحسب المساران محاولات الحساب معًا.
  const identifier = parsed.data.username.trim().toLowerCase().replace(/^@(?=[a-z0-9_]+$)/, "");
  if (!(await allow("login-ip", req.ip ?? "unknown", 60))) return tooMany(res);
  if (!identifier || identifier.length > 254) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }
  const matches = await db.select().from(usersTable)
    .where(identifier.includes("@") ? eq(usersTable.email, identifier) : eq(usersTable.username, identifier))
    .limit(2);
  const user = matches.length === 1 ? matches[0] : undefined;
  const username = user?.username ?? identifier;
  if (!(await allow("login", username, 5))) return tooMany(res);
  if (
    !user?.isActive ||
    !verifyPassword(parsed.data.password, user.passwordHash, user.passwordSalt)
  ) {
    res.status(401).json({ error: "Invalid username or password" });
    return;
  }
  const token = await startSession(req, user, parsed.data.rememberMe);
  if (!token) {
    res.sendStatus(401);
    return;
  }
  await clearLoginAttempts(username);
  res.json({ ...serializeOwnUser(user), token });
});
// نهاية الدخول

// بداية الخروج: نحذف سجل الجهاز فقط أو كل سجلات الحساب حسب اختيار العضو.
router.post("/auth/logout", async (req, res) => {
  if (req.authHash && req.userId) {
    await db
      .delete(userTokensTable)
      .where(
        and(
          eq(userTokensTable.userId, req.userId),
          eq(userTokensTable.tokenHash, req.authHash),
        ),
      );
  }
  await clearSession(req, res);
  res.status(204).end();
});

router.post("/auth/logout-all", requireUser, async (req, res) => {
  const id = getUserId(req)!;
  await db.transaction(async (tx) => {
    await tx
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, id))
      .for("update");
    await revokeAll(tx, id);
  });
  await clearSession(req, res);
  res.status(204).end();
});
// نهاية الخروج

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

// بداية الاستعادة: لا نكشف إن كان العنوان مسجلاً أو إذا فشل التسليم.
router.post("/auth/forgot-password", async (req, res) => {
  const parsed = ForgotPasswordBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  if (!(await allow("reset-ip", req.ip ?? "unknown", 30))) return tooMany(res);
  const response = { ok: true, emailConfigured: isEmailConfigured() };
  if (await allow("reset-email", email, 3)) {
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, email))
      .limit(1);
    if (user?.isActive) await issueCode(user, "reset");
  }
  res.json(response);
});

router.post("/auth/reset-password", async (req, res) => {
  const parsed = ResetPasswordBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }
  if (!(await allow("reset-verify-ip", req.ip ?? "unknown", 60)))
    return tooMany(res);
  const email = parsed.data.email.trim().toLowerCase();
  const [user] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);
  if (
    !user ||
    !(await replacePassword(
      user.id,
      "reset",
      parsed.data.code.trim(),
      parsed.data.newPassword,
      email,
    ))
  ) {
    res.status(400).json({ error: "Invalid or expired code." });
    return;
  }
  // نطلب دخولاً جديداً بعد الاستعادة ولا ننشئ رمز دخول تلقائياً.
  await clearSession(req, res);
  res.json({ ok: true });
});
// نهاية الاستعادة

// بداية تغيير كلمة المرور من داخل الحساب
router.post("/auth/request-password-change", requireUser, async (req, res) => {
  const id = getUserId(req)!;
  if (!(await allow("change-password", String(id), 3))) return tooMany(res);
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, id))
    .limit(1);
  if (!user || !(await issueCode(user, "change"))) {
    res.status(503).json({ error: "Email delivery unavailable." });
    return;
  }
  res.json({ ok: true, emailConfigured: true });
});

router.post("/auth/confirm-password-change", requireUser, async (req, res) => {
  const { code, newPassword } = req.body ?? {};
  if (
    typeof code !== "string" ||
    typeof newPassword !== "string" ||
    newPassword.length < 8 ||
    !(await replacePassword(
      getUserId(req)!,
      "change",
      code.trim(),
      newPassword,
    ))
  ) {
    res.status(400).json({ error: "Invalid password or expired code." });
    return;
  }
  await clearSession(req, res);
  res.json({ ok: true });
});
// نهاية تغيير كلمة المرور

router.use(emailChangeRouter);
export default router;
