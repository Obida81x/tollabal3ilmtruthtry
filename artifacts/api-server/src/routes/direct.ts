import { run } from "@workspace/db";
import {notifyDevices} from "../lib/push";
import { Router } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { requireUser } from "../lib/auth";
import { allow, tooMany } from "../lib/limits";
import { z } from "zod";

// لا نأخذ هوية المرسل أو القسم من المتصفح، ولا توجد صلاحية استثنائية للإدارة.
import {assetKey,claim} from "../lib/room-assets"
const router = Router();
router.use("/direct", requireUser, (_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
router.get("/direct", async (req, res) => {
  const me = req.userId!;
  const result = await run(db,sql`
 WITH recent AS (
 SELECT recipient_id AS peer,max(id) AS latest FROM direct_messages WHERE sender_id=${me} AND section=(SELECT gender FROM users WHERE id=${me}) GROUP BY recipient_id
 UNION ALL
 SELECT sender_id AS peer,max(id) AS latest FROM direct_messages WHERE recipient_id=${me} AND section=(SELECT gender FROM users WHERE id=${me}) GROUP BY sender_id)
 SELECT u.id,u.display_name AS "displayName",u.username,u.avatar_url AS "avatarUrl",max(recent.latest) AS latest FROM users u
 JOIN users self ON self.id=${me} AND self.is_active AND self.gender=u.gender
 JOIN recent ON recent.peer=u.id WHERE NOT EXISTS (SELECT 1 FROM member_blocks WHERE (owner_id=self.id AND peer_id=u.id) OR (peer_id=self.id AND owner_id=u.id)) AND u.is_active AND u.gender IN ('male','female')
 GROUP BY u.id ORDER BY max(recent.latest) DESC`);
  res.json(result.rows);
});
router.route("/direct/:peer").get(thread).post(thread);
async function thread(
  req: import("express").Request,
  res: import("express").Response,
) {
  const me = req.userId!,
    peer = Number(req.params.peer);
  if (
    !Number.isSafeInteger(peer) ||
    peer <= 0 ||
    peer > 2147483647 ||
    peer === me
  ) {
    res.sendStatus(400);
    return;
  }
  const attachment=assetKey.safeParse(req.body?.assetId)
 if(!attachment.success){res.sendStatus(400);return}
 const writing = req.method === "POST";
  const body = z.string().trim().min(1).max(1000).safeParse(req.body?.content);
  if (writing && !body.success) {
    res.sendStatus(400);
    return;
  }
  if (writing && !(await allow("direct", String(me), 30, 60)))
    return tooMany(res);
  const before = Number(req.query.before ?? 2147483648);
  if (!Number.isSafeInteger(before) || before < 1 || before > 2147483648) {
    res.sendStatus(400);
    return;
  }
  const result = await db.transaction(async (tx) => {
    // أقفال مشتركة تمنع تغيير القسم بين التحقق والكتابة.
    const pair = await run(tx,
      sql`SELECT id,gender,display_name AS "displayName",username,avatar_url AS "avatarUrl" FROM users WHERE id IN (${me},${peer}) AND is_active AND gender IN ('male','female') ORDER BY id FOR SHARE`,
    );
    if (pair.rows.length !== 2 || pair.rows[0]!.gender !== pair.rows[1]!.gender)
      return null;
    if((await run(tx,sql`SELECT 1 FROM member_blocks WHERE (owner_id=${me} AND peer_id=${peer}) OR (peer_id=${me} AND owner_id=${peer})`)).rows.length)return null;
    const section = String(pair.rows[0]!.gender);
    if (writing) {
      if(attachment.data&&!await claim(tx,attachment.data,me))return null;
      await run(tx,
        sql`INSERT INTO direct_messages(sender_id,recipient_id,section,content,asset_id) VALUES (${me},${peer},${section},${body.data!},${attachment.data??null})`,
      );
      return { ok: true };
    }
    const messages =
      await run(tx,sql`SELECT id,content,asset_id AS "assetId",(SELECT mime FROM room_assets WHERE id=asset_id) AS mime,sender_id AS "userId",created_at AS "createdAt" FROM direct_messages WHERE section=${section}
   AND ((sender_id=${me} AND recipient_id=${peer}) OR (sender_id=${peer} AND recipient_id=${me}))
   AND id<${before} ORDER BY id DESC LIMIT 51`);
    return {
      peer: pair.rows.find((u) => u.id === peer),
      messages: messages.rows.slice(0, 50).reverse(),
      more: messages.rows.length > 50,
    };
  });
  if (!result) {
    res.sendStatus(403);
    return;
  }
  if(writing)void notifyDevices(me,{peer});
  res.status(writing ? 201 : 200).json(result);
}
export default router;
// نهاية الرسائل الخاصة
