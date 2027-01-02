import { Router } from "express";
import { OAuth2Client } from "google-auth-library";
import { randomBytes, createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, settingsTable, usersTable } from "@workspace/db";
import { serializeOwnUser } from "../lib/serializers";
import { startSession } from "../lib/sessions";
import { requireUser } from "../lib/auth";
import { allow, tooMany } from "../lib/limits";
// بداية تسجيل Google. الربط يتطلب جلسة قائمة وبريداً مطابقاً ولا يعتمد الدخول على البريد وحده.
declare module "express-session" {
  interface SessionData {
    googleSignup?: {email:string; key:string; time:number};
    googleFlow?: { state: string; time: number; linkId: number | null; initiator?: number | null };
  }
}
const router = Router();
const communityOrigin = "https://tollabal3ilmcommunity.vercel.app";
const legacyOrigin = "https://tollabal3ilmtruthtry-api-server.vercel.app";
function client() {
  const {
    GOOGLE_LOGIN_ID: id,
    GOOGLE_LOGIN_SECRET: secret,
    GOOGLE_LOGIN_CALLBACK: callback,
  } = process.env;
  return id && secret && callback?.startsWith("https://")
    ? new OAuth2Client(id, secret, callback)
    : null;
}
function meetConfig() {
  const {
    MEET_CLIENT_ID: id,
    MEET_CLIENT_SECRET: secret,
    MEET_REFRESH_TOKEN: token,
  } = process.env;
  return id && secret && token ? { id, secret, token } : null;
}
// بداية الدخول الأصلي. لا نقبل معرّف العضو من الهاتف ولا نربط بالبريد وحده.
router.post("/google/native", async (req, res) => {
  const audience = process.env.GOOGLE_LOGIN_ID;
  if (!audience) { res.sendStatus(503); return; }
  const {idToken, link = false} = req.body ?? {};
  if (!req.is("application/json") || typeof idToken !== "string" || idToken.length > 8192 ||
      typeof link !== "boolean" || link !== Boolean(req.userId)) {
    res.sendStatus(400); return;
  }
  if (!(await allow("google-native", req.ip ?? "unknown", 30, 600))) return tooMany(res);
  const ticket = await new OAuth2Client().verifyIdToken({idToken, audience}).catch(() => null);
  const payload = ticket?.getPayload();
  if (!payload?.email_verified || !payload.email || !payload.sub) {
    res.sendStatus(403); return;
  }
  const email = payload.email.trim().toLowerCase();
  const key = "google:" + createHash("sha256").update(payload.sub).digest("base64url");
  const [binding] = await db.select().from(settingsTable).where(eq(settingsTable.key, key));
  if (!link && !binding) {
    const [old] = await db.select({id: usersTable.id}).from(usersTable).where(eq(usersTable.email, email));
    if (old) { res.status(409).json({error:"سجل الدخول بكلمة المرور أولاً ثم اربط Google من الإعدادات"}); return; }
    res.json({signup:true, email}); return;
  }
  const id = link ? req.userId! : Number(binding?.value);
  if (!Number.isSafeInteger(id) || id < 1) { res.sendStatus(403); return; }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id,id));
  if (!user?.isActive || user.email?.toLowerCase() !== email) { res.sendStatus(403); return; }
  if (link) {
    const added = await db.insert(settingsTable).values({key,value:String(id)}).onConflictDoNothing().returning();
    if (!added.length && binding?.value !== String(id)) { res.sendStatus(409); return; }
    res.json({ok:true}); return;
  }
  const token = await startSession(req,user,true);
  if (!token) { res.sendStatus(403); return; }
  res.json({...serializeOwnUser(user),token});
});
// نهاية الدخول الأصلي
router.get("/google/options", (_req, res) => {
  res.json({ login: !!client(), meet: !!meetConfig() });
});
router.post("/google/start", async (req, res) => {
  const oauth = client();
  if (!oauth) {
    res.sendStatus(503);
    return;
  }
  const link = req.body?.link;
  if (!req.is("application/json") || (link !== undefined && typeof link !== "boolean")) {
    res.sendStatus(400);
    return;
  }
  if (link && !req.userId) {
    res.sendStatus(401);
    return;
  }
  if (!(await allow("google-start", req.ip ?? "unknown", 60)))
    return tooMany(res);
  // بداية تحديد مسار العودة. ملف الجلسة خاص بالنطاق الذي بدأ منه العضو.
  const origin = req.get("origin");
  const callbackOrigin = new URL(process.env.GOOGLE_LOGIN_CALLBACK!).origin;
  const route = origin === communityOrigin && callbackOrigin === legacyOrigin
    ? "community." : origin === legacyOrigin && callbackOrigin === communityOrigin
      ? "legacy." : "";
  const state = route + randomBytes(32).toString("hex");
  // نهاية تحديد مسار العودة.
  delete req.session.googleSignup;
  req.session.googleFlow = {
    state,
    time: Date.now(),
    // تسجيل الدخول من جلسة مفتوحة لا يمنح إذن ربط الحساب.
    initiator: req.userId ?? null,
    linkId: link ? req.userId! : null,
  };
  res.json({
    url: oauth.generateAuthUrl({
      state,
      scope: ["openid", "email"],
      prompt: "select_account",
      access_type: "online",
    }),
  });
});
// نعيد الرد إلى مسار ثابت في أحد عنواني المنصة فقط. لا نقبل روابط من المستخدم.
// لا يتم تبادل الرمز إلا بعد فحص الحالة والجلسة على النطاق الذي بدأ الطلب.
router.get(["/google/callback", "/google/finish"], async (req, res) => {
  res.set("Referrer-Policy", "no-referrer");
  const { state, code } = req.query;
  if (req.path === "/google/callback" && typeof state === "string" &&
      /^(community|legacy)\.[a-f0-9]{64}$/.test(state)) {
    const target = state.startsWith("community.") ? communityOrigin : legacyOrigin;
    if (typeof code !== "string" || !code || code.length > 4096 || req.query.error) {
      res.redirect(303, target + "/login?google=failed");
      return;
    }
    const params = new URLSearchParams({ state, code });
    res.redirect(303, target + "/api/google/finish?" + params.toString());
    return;
  }
  const flow = req.session.googleFlow,
    oauth = client();
  const fail = () => res.redirect("/login?google=failed");
  if (
    !flow ||
    typeof flow.state !== "string" || !flow.state ||
    Date.now() - flow.time > 600000 ||
    flow.state !== req.query.state ||
    typeof req.query.code !== "string" ||
    !oauth ||
    (flow.initiator ?? flow.linkId) !== (req.userId ?? null)
  ) {
    fail();
    return;
  }
  delete req.session.googleFlow;
  try {
    const { tokens } = await oauth.getToken(req.query.code);
    if (!tokens.id_token) {
      fail();
      return;
    }
    const payload = (
      await oauth.verifyIdToken({
        idToken: tokens.id_token,
        audience: process.env.GOOGLE_LOGIN_ID!,
      })
    ).getPayload();
    if (!payload?.sub || !payload.email_verified || !payload.email) {
      fail();
      return;
    }
    const key =
      "google:" + createHash("sha256").update(payload.sub).digest("base64url");
    const [binding] = await db
      .select()
      .from(settingsTable)
      .where(eq(settingsTable.key, key));
    // البريد وحده لا يمنح جلسة لحساب سابق غير مرتبط.
    if(!flow.linkId&&!binding){
      const email=payload.email.trim().toLowerCase()
      const [old]=await db.select({id:usersTable.id}).from(usersTable).where(eq(usersTable.email,email)).limit(1)
      if(old){res.redirect("/login?google=unlinked");return}
      if(req.userId){res.redirect("/login?google=switch");return}
      req.session.googleSignup={email,key,time:Date.now()}
      res.redirect("/register?google=complete");return
    }
    const id = flow.linkId ?? Number(binding?.value);
    if (!Number.isSafeInteger(id) || id < 1) {
      fail();
      return;
    }
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, id));
    if (
      !user?.isActive ||
      user.email?.toLowerCase() !== payload.email.toLowerCase()
    ) {
      fail();
      return;
    }
    if (flow.linkId) {
      const inserted = await db
        .insert(settingsTable)
        .values({ key, value: String(id) })
        .onConflictDoNothing()
        .returning();
      if (!inserted.length && binding?.value !== String(id)) {
        fail();
        return;
      }
      res.redirect("/profile/" + id + "?google=linked");
      return;
    }
    if (!(await startSession(req, user, true))) {
      fail();
      return;
    }
    res.redirect("/home");
  } catch {
    fail();
  }
});
router.get("/google/signup",(req,res)=>{
 const pending=req.session.googleSignup
 if(req.userId||!pending||Date.now()-pending.time>600000){res.sendStatus(410);return}
 res.json({email:pending.email})
})
router.post("/google/unlink", requireUser, async (req, res) => {
  const { and, like } = await import("drizzle-orm");
  await db
    .delete(settingsTable)
    .where(
      and(
        like(settingsTable.key, "google:%"),
        eq(settingsTable.value, String(req.userId)),
      ),
    );
  res.json({ ok: true });
});
// نهاية الدخول وبداية إنشاء مجلس بحساب المنصة المخصص للمشرفين
router.post("/google/meet", requireUser, async (req, res) => {
  const [me] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, req.userId!));
  if (!me?.isAdmin || !me.isActive) {
    res.sendStatus(403);
    return;
  }
  const cfg = meetConfig();
  if (!cfg) {
    res.sendStatus(503);
    return;
  }
  if (!(await allow("meet", String(me.id), 10))) return tooMany(res);
  try {
    const oauth = new OAuth2Client(cfg.id, cfg.secret);
    oauth.setCredentials({ refresh_token: cfg.token });
    const { token } = await oauth.getAccessToken();
    if (!token) throw Error();
    const response = await fetch("https://meet.googleapis.com/v2/spaces", {
      method: "POST",
      body: "{}",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw Error();
    const { meetingUri } = (await response.json()) as { meetingUri: string };
    if (!/^https:\/\/meet\.google\.com\/[a-z-]+$/.test(meetingUri))
      throw Error();
    res.json({ url: meetingUri });
  } catch {
    res.sendStatus(502);
  }
});
// نهاية إنشاء المجلس
export default router;
