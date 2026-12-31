import { insertOne, run } from "@workspace/db";
import { Router, type IRouter } from "express";
import { sql,desc, eq, gte } from "drizzle-orm";
import { db, storiesTable, usersTable } from "@workspace/db";
import { CreateStoryBody } from "@workspace/api-zod";
import { serializeUser } from "../lib/serializers";
import { requireUser, getUserId } from "../lib/auth";

const router: IRouter = Router();

router.get("/stories", async (_req, res): Promise<void> => {
  const now = new Date();
  const rows = await db
    .select({ story: storiesTable, user: usersTable })
    .from(storiesTable)
    .innerJoin(usersTable, eq(usersTable.id, storiesTable.userId))
    .where(gte(storiesTable.expiresAt, now))
    .orderBy(desc(storiesTable.createdAt));

  const grouped = new Map<
    number,
    { user: ReturnType<typeof serializeUser>; stories: typeof rows[number]["story"][] }
  >();
  for (const r of rows) {
    if (!grouped.has(r.user.id)) {
      grouped.set(r.user.id, { user: serializeUser(r.user), stories: [] });
    }
    grouped.get(r.user.id)!.stories.push(r.story);
  }
  res.json(
    Array.from(grouped.values()).map((g) => ({
      user: g.user,
      stories: g.stories.map((s) => ({
        id: s.id,
        userId: s.userId,
        content: s.content,
        audioUrl:s.audioUrl,imageUrl: s.imageUrl,
        videoUrl: s.videoUrl,
        expiresAt: s.expiresAt,
        createdAt: s.createdAt,
      })),
    })),
  );
});

router.post("/stories", requireUser, async (req, res): Promise<void> => {
  const audio=req.body?.audioUrl??null
  if(audio!==null&&(typeof audio!=="string"||!/^https:\/\/res\.cloudinary\.com\/[\w-]+\/video\/upload\//.test(audio)||audio.length>2048||req.body?.videoUrl||req.body?.imageUrl)){res.sendStatus(400);return}
  const parsed = CreateStoryBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request data." });
    return;
  }
  const userId = getUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const [row] = await insertOne(db,storiesTable,{
      userId,
      content: parsed.data.content,
      audioUrl:audio,imageUrl: parsed.data.imageUrl ?? null,
      videoUrl: parsed.data.videoUrl ?? null,
      expiresAt,
    });
  if (!row) {
    res.status(500).json({ error: "Failed to create story" });
    return;
  }
  res.status(201).json({
    id: row.id,
    userId: row.userId,
    content: row.content,
    audioUrl:row.audioUrl,imageUrl: row.imageUrl,
    videoUrl: row.videoUrl,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
  });
});

// لا يظهر سجل المشاهدات إلا لصاحب القصة، ونستبعد مشاهدته الشخصية.
router.route("/stories/:id/views").all(requireUser,async(req,res)=>{
 const id=Number(req.params.id),me=req.userId!
 if(!Number.isInteger(id)||id<1||id>2147483647){res.sendStatus(400);return}
 if(req.method==="POST"){
 await run(db,sql`INSERT INTO story_views(story_id,viewer_id) SELECT id,${me} FROM stories WHERE id=${id} AND expires_at>now() AND user_id<>${me} ON DUPLICATE KEY UPDATE viewed_at=story_views.viewed_at`)
 res.sendStatus(204);return}
 if(req.method!=="GET"){res.sendStatus(405);return}
 const [owned]=(await run(db,sql`SELECT id FROM stories WHERE id=${id} AND expires_at>now() AND user_id=${me}`)).rows
 if(!owned){res.sendStatus(403);return}
 const list=await run(db,sql`SELECT u.id,u.display_name AS name,u.username FROM story_views v JOIN users u ON v.viewer_id=u.id WHERE story_id=${id} ORDER BY viewed_at DESC`)
 res.json(list.rows)
})
export default router;
