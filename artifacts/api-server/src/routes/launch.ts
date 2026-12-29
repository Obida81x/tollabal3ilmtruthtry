import {subscribe} from "../lib/push";
import { Router, type RequestHandler } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "../lib/auth";
import { allow, tooMany } from "../lib/limits";
const router = Router();
const id = z.number().int().positive().max(2147483647);
const main: RequestHandler = async (req, res, next) => {
  if (
    !req.userId ||
    !(
      await db.execute(
        sql`SELECT id FROM users WHERE id=${req.userId} AND is_active AND is_admin AND is_main_admin`,
      )
    ).rows.length
  ) {
    res.sendStatus(403);
    return;
  }
  next();
};
// بداية إعدادات الصيانة. نضمن بقاء تسجيل دخول المشرف وإعادة فتح الموقع.
const flags = z
  .object({ maintenance: z.boolean(), closed: z.boolean() })
  .strict();
let cached: { until: number; data: z.infer<typeof flags> } | undefined;
async function config() {
  if (cached && cached.until > Date.now()) return cached.data;
  const r = (
    await db.execute(
      sql`SELECT value FROM settings WHERE key='launch:availability'`,
    )
  ).rows[0];
  const data = r
    ? flags.parse(JSON.parse(String(r.value)))
    : { maintenance: false, closed: false };
  cached = { until: Date.now() + 3000, data };
  return data;
}
router.get("/availability", async (_, res) => {
  res.json(await config());
});
router.put("/availability", requireUser, main, async (req, res) => {
  const f = flags.safeParse(req.body);
  if (!f.success) {
    res.sendStatus(400);
    return;
  }
  await db.execute(
    sql`INSERT INTO settings(key,value) VALUES('launch:availability',${JSON.stringify(f.data)}) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=now()`,
  );
  cached = undefined;
  res.json(f.data);
});
router.use(async (req, res, next) => {
  const path = req.path.toLowerCase().replace(/\/+$/, "");
  if (
    [
      "/auth/me",
      "/auth/login",
      "/auth/logout",
      "/auth/logout-all",
      "/auth/forgot-password",
      "/auth/reset-password",
      "/google/options",
      "/app/stores",
    ].includes(path)
  ) {
    next();
    return;
  }
  const f = await config();
  if (f.closed && ["/auth/register", "/auth/register/code"].includes(path)) {
    res.status(403).json({ error: "registration_closed" });
    return;
  }
  if (
    f.maintenance &&
    (!req.userId ||
      !(
        await db.execute(
          sql`SELECT id FROM users WHERE id=${req.userId} AND is_admin AND is_main_admin AND is_active`,
        )
      ).rows.length)
  ) {
    res.status(503).json({ error: "maintenance" });
    return;
  }
  next();
});
// زيارات تقريبية، لا نخزن العناوين أو سجل تصفح الأعضاء.
router.post("/visit", async (req, res) => {
  if (await allow("site-visit", req.ip ?? "unknown", 120, 60))
    await db.execute(
      sql`INSERT INTO site_counts(day,visits) VALUES(current_date,1) ON CONFLICT(day) DO UPDATE SET visits=site_counts.visits+1`,
    );
  res.sendStatus(204);
});
router.use("/hub", requireUser);
router.post("/hub/push",subscribe);
// بداية التنبيهات في الخلفية. لا نحتسب الفحص زيارة ولا نرسل معلومات عن الأشخاص.
const incomingMessages=(me:number)=>sql` SELECT 'dm' AS kind,d.sender_id AS target,u.display_name AS name,max(d.created_at) AS at FROM direct_messages d JOIN users u ON u.id=d.sender_id AND u.is_active AND u.gender=d.section JOIN users self ON self.id=d.recipient_id AND self.gender=d.section
 WHERE d.recipient_id=${me} AND NOT EXISTS (SELECT FROM member_blocks WHERE (owner_id=${me} AND peer_id=u.id) OR (peer_id=${me} AND owner_id=u.id)) GROUP BY d.sender_id,u.display_name
 UNION ALL SELECT 'group',g.id,g.name,max(m.created_at) FROM chat_messages m JOIN chat_groups g ON m.group_id=g.id JOIN users self ON self.id=${me} AND self.gender=g.gender WHERE m.user_id<>self.id AND m.created_at>=self.created_at AND NOT EXISTS(SELECT 1 FROM member_blocks WHERE owner_id=self.id AND peer_id=m.user_id) GROUP BY g.id,g.name
`
router.get("/hub/mobile",async(req,res)=>{
 const me=req.userId!;
 // قراءة واحدة تعيد صفاً واحداً فقط حتى عند غياب الرسائل.
 const result=await db.execute(sql`
   SELECT max(at) FILTER (WHERE kind='dm') AS dm,
          max(at) FILTER (WHERE kind='group') AS room,
          (SELECT seen_at FROM member_preferences WHERE user_id=${me}) AS seen
   FROM (${incomingMessages(me)}) incoming`)
 const row=result.rows[0]!
 const alerts=[]
 if(row.dm)alerts.push({kind:"dm",at:new Date(String(row.dm)).getTime()})
 if(row.room)alerts.push({kind:"group",at:new Date(String(row.room)).getTime()})
 res.set("Cache-Control","private, no-store").json({
  account:me,seen:row.seen?new Date(String(row.seen)).getTime():0,alerts
 })
})
// نهاية التنبيهات في الخلفية
router.get("/hub", async (req, res) => {
  const me = req.userId!;
  await db.execute(
    sql`INSERT INTO member_preferences(user_id,active_on) VALUES(${me},current_date) ON CONFLICT(user_id) DO UPDATE SET active_on=current_date WHERE member_preferences.active_on IS DISTINCT FROM current_date`,
  );
  const data = await db.execute(sql`SELECT now() AS stamp,seen_at AS seen,
 (SELECT coalesce(json_agg(post_id ORDER BY saved_at DESC),'[]') FROM saved_posts WHERE owner_id=${me}) AS saved,
 (SELECT coalesce(json_agg(json_build_object('id',u.id,'name',u.display_name)),'[]') FROM member_blocks b JOIN users u ON u.id=b.peer_id WHERE b.owner_id=${me}) AS blocked,
 (SELECT coalesce(json_object_agg(user_id,badge),'{}') FROM member_preferences WHERE badge IS NOT NULL) AS badges,
 (SELECT id FROM community_cases WHERE reporter=${me} AND kind='deletion' AND (decision IS NULL OR decision='review') LIMIT 1) AS deletion
 FROM member_preferences WHERE user_id=${me}`);
  const alerts = await db.execute(sql`SELECT * FROM (
 ${incomingMessages(me)}
 UNION ALL SELECT 'comment',c.post_id,u.display_name,c.created_at FROM post_comments c JOIN posts p ON p.id=c.post_id JOIN users u ON u.id=c.user_id WHERE p.user_id=${me} AND c.user_id<>${me} AND NOT EXISTS (SELECT 1 FROM moderated_comments WHERE comment_id=c.id)
 UNION ALL SELECT 'meeting',id,title,created_at FROM meetings WHERE kind='live' AND scheduled_for BETWEEN now() AND now()+interval '7 days'
 ) n ORDER BY at DESC LIMIT 30`);
  const row = data.rows[0]!;
  const iso = (v: unknown) => new Date(String(v)).toISOString();
  res.json({
    ...row,
    stamp: iso(row.stamp),
    seen: row.seen ? iso(row.seen) : null,
    alerts: alerts.rows.map((a) => ({ ...a, at: iso(a.at) })),
  });
});
router.post("/hub/seen", async (req, res) => {
  const stamp = z.string().datetime().safeParse(req.body?.stamp);
  if (!stamp.success) {
    res.sendStatus(400);
    return;
  }
  await db.execute(
    sql`UPDATE member_preferences SET seen_at=greatest(seen_at,least(now(),${stamp.data}::timestamptz)) WHERE user_id=${req.userId!}`,
  );
  res.json({ ok: true });
});
router.post("/hub/save", async (req, res) => {
  const r = z.object({ id, on: z.boolean() }).safeParse(req.body);
  if (!r.success) {
    res.sendStatus(400);
    return;
  }
  const me = req.userId!,
    post = r.data.id;
  if (r.data.on) {
    const row = await db.execute(
      sql`INSERT INTO saved_posts(owner_id,post_id) SELECT ${me},id FROM posts WHERE id=${post} ON CONFLICT DO NOTHING RETURNING post_id`,
    );
    if (
      !row.rows.length &&
      !(await db.execute(sql`SELECT 1 FROM posts WHERE id=${post}`)).rows.length
    ) {
      res.sendStatus(404);
      return;
    }
  } else
    await db.execute(
      sql`DELETE FROM saved_posts WHERE owner_id=${me} AND post_id=${post}`,
    );
  res.json({ ok: true });
});
router.post("/hub/block", async (req, res) => {
  const r = z.object({ id, on: z.boolean() }).safeParse(req.body);
  if (!r.success || r.data.id === req.userId) {
    res.sendStatus(400);
    return;
  }
  const me = req.userId!,
    peer = r.data.id;
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT id FROM users WHERE id IN (${me},${peer}) ORDER BY id FOR UPDATE`,
    );
    if (r.data.on)
      await tx.execute(
        sql`INSERT INTO member_blocks(owner_id,peer_id) SELECT ${me},id FROM users WHERE id=${peer} ON CONFLICT DO NOTHING`,
      );
    else
      await tx.execute(
        sql`DELETE FROM member_blocks WHERE owner_id=${me} AND peer_id=${peer}`,
      );
  });
  res.json({ ok: true });
});
// البلاغات تخص المحتوى العام فقط ولا تعطي الإدارة منفذاً للمحادثات الخاصة.
router.post("/hub/case", async (req, res) => {
  const me = req.userId!;
  const input = z
    .object({
      kind: z.enum(["user", "post", "comment", "deletion"]),
      target: id,
      reason: z.string().trim().min(8).max(800),
    })
    .safeParse(req.body);
  if (!input.success) {
    res.sendStatus(400);
    return;
  }
  const { kind, target, reason } = input.data;
  if (!(await allow("report", String(me), 15, 3600))) return tooMany(res);
  if (kind === "deletion") {
    if (target !== me) {
      res.sendStatus(403);
      return;
    }
  } else {
    const found = await db.execute(
      kind === "user"
        ? sql`SELECT id AS author FROM users WHERE id=${target}`
        : kind === "post"
          ? sql`SELECT user_id AS author FROM posts WHERE id=${target}`
          : sql`SELECT user_id AS author FROM post_comments WHERE id=${target}`,
    );
    if (!found.rows.length || found.rows[0]?.author === me) {
      res.sendStatus(400);
      return;
    }
  }
  const result = await db.execute(
    sql`INSERT INTO community_cases(reporter,kind,target,reason) VALUES(${me},${kind},${target},${reason}) ON CONFLICT DO NOTHING RETURNING id`,
  );
  res.status(result.rows.length ? 201 : 409).json({ ok: !!result.rows.length });
});
router.post("/hub/cancel", async (req, res) => {
  await db.execute(
    sql`UPDATE community_cases SET decision='cancel',reviewed_at=now() WHERE kind='deletion' AND reporter=${req.userId!} AND (decision IS NULL OR decision='review')`,
  );
  res.json({ ok: true });
});
router.use("/hub/admin", main);
router.get("/hub/admin", async (req, res) => {
  const offset = Number(req.query.offset ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 2147483647) {
    res.sendStatus(400);
    return;
  }
  const cases =
    await db.execute(sql`SELECT c.id,c.kind,c.target,EXISTS(SELECT 1 FROM moderated_comments WHERE comment_id=m.id) AS hidden,c.reason,c.decision,c.created_at,u.username AS reporter,
 coalesce(p.user_id,m.user_id,a.id) AS author,coalesce(p.content,m.content,a.display_name) AS summary
 FROM community_cases c JOIN users u ON u.id=c.reporter LEFT JOIN posts p ON c.kind='post' AND p.id=c.target
 LEFT JOIN post_comments m ON c.kind='comment' AND m.id=c.target LEFT JOIN users a ON c.kind IN ('user','deletion') AND a.id=c.target
 WHERE c.decision IS NULL OR c.decision='review' OR EXISTS(SELECT 1 FROM moderated_comments WHERE comment_id=m.id) ORDER BY (c.decision IS NULL OR c.decision='review') DESC,c.id LIMIT 50 OFFSET ${offset}`);
  const stats = await db.execute(
    sql`SELECT (SELECT count(*)::int FROM users) AS members,(SELECT count(*)::int FROM member_preferences WHERE active_on=current_date) AS active,(SELECT count(*)::int FROM post_comments WHERE created_at>=current_date) AS comments,(SELECT coalesce(sum(visits),0)::int FROM site_counts WHERE day=current_date) AS visits`,
  );
  res.json({ cases: cases.rows, stats: stats.rows[0] });
});
// إخفاء التعليق قابل للتراجع ولا يغيّر نصّه.
router.post("/hub/admin/comment", async (req, res) => {
  const r = z.object({ id, hidden: z.boolean() }).safeParse(req.body);
  if (!r.success) {
    res.sendStatus(400);
    return;
  }
  const target = sql`SELECT m.id FROM post_comments m JOIN community_cases c ON c.kind='comment' AND c.target=m.id WHERE c.id=${r.data.id}`;
  const result = await db.execute(
    r.data.hidden
      ? sql`INSERT INTO moderated_comments(comment_id,reviewer) SELECT q.id,${req.userId!} FROM (${target}) q ON CONFLICT DO NOTHING RETURNING comment_id`
      : sql`DELETE FROM moderated_comments WHERE comment_id IN (${target}) RETURNING comment_id`,
  );
  res.status(result.rows.length ? 200 : 409).json({ ok: !!result.rows.length });
});
router.post("/hub/admin/review", async (req, res) => {
  const r = z
    .object({ id, decision: z.enum(["dismiss", "resolve", "review"]) })
    .safeParse(req.body);
  if (!r.success) {
    res.sendStatus(400);
    return;
  }
  const { decision } = r.data;
  const changed = await db.execute(
    sql`UPDATE community_cases SET decision=${decision},reviewer=${req.userId!},reviewed_at=now() WHERE id=${r.data.id} AND (decision IS NULL OR decision='review') AND (kind<>'deletion' OR ${decision}::text<>'resolve') RETURNING id`,
  );
  res
    .status(changed.rows.length ? 200 : 409)
    .json({ ok: !!changed.rows.length });
});
router.post("/hub/admin/badge", async (req, res) => {
  const r = z
    .object({ id, badge: z.enum(["scholar", "official"]).nullable() })
    .safeParse(req.body);
  if (!r.success) {
    res.sendStatus(400);
    return;
  }
  const result = await db.execute(
    sql`INSERT INTO member_preferences(user_id,badge) SELECT id,${r.data.badge} FROM users WHERE id=${r.data.id} AND is_active ON CONFLICT(user_id) DO UPDATE SET badge=excluded.badge RETURNING user_id`,
  );
  res.status(result.rows.length ? 200 : 404).json({ ok: !!result.rows.length });
});
export default router;
// نهاية المراجعة، الحذف اليدوي فقط بعد التحقق من صاحب الطلب.
