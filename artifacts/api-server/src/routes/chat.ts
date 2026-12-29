import {notifyDevices} from "../lib/push";
import { Router, type IRouter } from "express";
import { asc, desc, eq, sql } from "drizzle-orm";
import {
  db,
  chatGroupsTable,
  chatMessagesTable,
  usersTable,
} from "@workspace/db";
import {
  GetChatGroupParams,
  ListChatMessagesParams,
  PostChatMessageParams,
  PostChatMessageBody,
} from "@workspace/api-zod";
import { z } from "zod";
import { serializeUser } from "../lib/serializers";
import { requireUser, getUserId } from "../lib/auth";

import {assetKey,claim} from "../lib/room-assets"
const router: IRouter = Router();

const CreateChatGroupBodySchema = z.object({
  name: z.string().min(2).max(80),
  description: z.string().nullable().optional(),
  gender: z.enum(["male", "female"]),
});

async function viewerInfo(req: import("express").Request): Promise<{ gender: string | null; isAdmin: boolean; isMainAdmin: boolean }> {
  const userId = getUserId(req);
  if (!userId) return { gender: null, isAdmin: false, isMainAdmin: false };
  const [u] = await db
    .select({ gender: usersTable.gender, isAdmin: usersTable.isAdmin, isMainAdmin: usersTable.isMainAdmin })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);
  return {
    gender: u?.gender ?? null,
    isAdmin: u?.isAdmin ?? false,
    isMainAdmin: u?.isMainAdmin ?? false,
  };
}

async function serializeGroup(g: typeof chatGroupsTable.$inferSelect) {
  const [memberAgg] = await db
    .select({
      members: sql<number>`count(distinct ${chatMessagesTable.userId})::int`,
      lastAt: sql<Date | null>`max(${chatMessagesTable.createdAt})`,
    })
    .from(chatMessagesTable)
    .where(eq(chatMessagesTable.groupId, g.id));
  return {
    id: g.id,
    name: g.name,
    description: g.description,
    gender: g.gender as "male" | "female",
    coverImageUrl: g.coverImageUrl,
    memberCount: memberAgg?.members ?? 0,
    lastMessageAt: memberAgg?.lastAt ?? null,
    createdAt: g.createdAt,
  };
}

router.get("/chat/groups", async (req, res): Promise<void> => {
  const info = await viewerInfo(req);

  let effectiveGender = info.gender;

  // Main admin can override the gender filter via ?gender= query param
  if (info.isMainAdmin && req.query.gender) {
    const g = req.query.gender as string;
    if (g === "male" || g === "female") {
      effectiveGender = g;
    }
  }

  const groups = await db
    .select()
    .from(chatGroupsTable)
    .where(effectiveGender ? eq(chatGroupsTable.gender, effectiveGender) : sql`false`)
    .orderBy(asc(chatGroupsTable.name));
  const result = await Promise.all(groups.map(serializeGroup));
  const pins=req.userId?(await db.execute(sql`SELECT group_id FROM pinned_groups WHERE owner_id=${req.userId}`)).rows:[]
 res.json(result.map(g=>({...g,pinned:pins.some(p=>p.group_id===g.id)})));
});

router.post("/chat/groups", requireUser, async (req, res): Promise<void> => {
  const info = await viewerInfo(req);
  if (!info.isAdmin) {
    res.status(403).json({ error: "Admin access required." });
    return;
  }

  const parsed = CreateChatGroupBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request data." });
    return;
  }

  const { name, description, gender } = parsed.data;
  if(!info.isMainAdmin && gender!==info.gender){res.sendStatus(403);return}
  const [group] = await db
    .insert(chatGroupsTable)
    .values({
      name,
      description: description ?? null,
      gender,
    })
    .returning();

  if (!group) {
    res.status(500).json({ error: "Failed to create halaqah group" });
    return;
  }

  res.status(201).json(await serializeGroup(group));
});

router.get("/chat/groups/:id", async (req, res): Promise<void> => {
  const parsed = GetChatGroupParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request data." });
    return;
  }
  const [group] = await db
    .select()
    .from(chatGroupsTable)
    .where(eq(chatGroupsTable.id, parsed.data.id))
    .limit(1);
  if (!group) {
    res.status(404).json({ error: "Group not found" });
    return;
  }
  const info = await viewerInfo(req);
  // Main admin can view any group regardless of gender
  if (!info.isMainAdmin && info.gender !== group.gender) {
    res.status(403).json({ error: "This halaqah is restricted" });
    return;
  }
  res.json(await serializeGroup(group));
});

router.get(
  "/chat/groups/:id/messages",
  async (req, res): Promise<void> => {
    const parsed = ListChatMessagesParams.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request data." });
      return;
    }
    const [group] = await db
      .select()
      .from(chatGroupsTable)
      .where(eq(chatGroupsTable.id, parsed.data.id))
      .limit(1);
    if (!group) {
      res.status(404).json({ error: "Group not found" });
      return;
    }
    const info = await viewerInfo(req);
    // Main admin can view messages from any group
    if (!info.isMainAdmin && info.gender !== group.gender) {
      res.status(403).json({ error: "This halaqah is restricted" });
      return;
    }
    const rows = await db
      .select({ msg: chatMessagesTable,
        mime:sql<string>`(SELECT mime FROM room_assets WHERE id=${chatMessagesTable.assetId})`, author: usersTable })
      .from(chatMessagesTable)
      .innerJoin(usersTable, eq(usersTable.id, chatMessagesTable.userId))
      .where(eq(chatMessagesTable.groupId, parsed.data.id))
      .orderBy(desc(chatMessagesTable.createdAt),desc(chatMessagesTable.id))
      .limit(200);
    res.json(
      rows.reverse().map((r) => ({
        id: r.msg.id,
        groupId: r.msg.groupId,
        userId: r.msg.userId,
        author: serializeUser(r.author),
        content: r.msg.content,
        audioUrl: r.msg.audioUrl,assetId:r.msg.assetId,mime:r.mime,
        createdAt: r.msg.createdAt,
      })),
    );
    void desc;
  },
);

router.post(
  "/chat/groups/:id/messages",
  requireUser,
  async (req, res): Promise<void> => {
    const params = PostChatMessageParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "Invalid request data." });
      return;
    }
    const body = PostChatMessageBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "Invalid request data." });
      return;
    }
    const userId = getUserId(req);
    if (!userId) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const [group] = await db
      .select()
      .from(chatGroupsTable)
      .where(eq(chatGroupsTable.id, params.data.id))
      .limit(1);
    if (!group) {
      res.status(404).json({ error: "Group not found" });
      return;
    }
    const info = await viewerInfo(req);
    if (info.gender !== group.gender) {
      res.status(403).json({ error: "This halaqah is restricted" });
      return;
    }
    const audioUrl = (req.body as { audioUrl?: string | null }).audioUrl ?? null;
    const textContent = (body.data as { content?: string }).content ?? "";
    if (!textContent.trim() && !audioUrl) {
      res.status(400).json({ error: "Message must have content or audio" });
      return;
    }
    const key=assetKey.safeParse(req.body?.assetId)
    if(!key.success||key.data&&audioUrl){res.sendStatus(400);return}
    const [msg] = await db.transaction(async tx=>{
      if(key.data&&!await claim(tx,key.data,userId))return []
      return tx
      .insert(chatMessagesTable)
      .values({
        groupId: params.data.id,
        userId,
        content: textContent,
        audioUrl,assetId:key.data??null,
      })
      .returning()});
    if (!msg) {
      res.sendStatus(409);
      return;
    }
    void notifyDevices(userId,{group:msg.groupId});
    const [author] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);
    res.status(201).json({
      id: msg.id,
      groupId: msg.groupId,
      userId: msg.userId,
      author: author ? serializeUser(author) : null,
      content: msg.content,
      audioUrl: msg.audioUrl,
      createdAt: msg.createdAt,
    });
  },
);

router.post("/chat/groups/:id/pin",requireUser,async(req,res)=>{
 const info=await viewerInfo(req),id=Number(req.params.id)
 if(!Number.isInteger(id)||id<=0||id>2147483647||typeof req.body?.pin!=="boolean"){res.sendStatus(400);return}
 const group=(await db.execute(sql`SELECT gender FROM chat_groups WHERE id=${id}`)).rows[0]
 if(!group||(!info.isMainAdmin&&group.gender!==info.gender)){res.sendStatus(403);return}
 await db.execute(req.body.pin?sql`INSERT INTO pinned_groups(owner_id,group_id) VALUES(${req.userId!},${id}) ON CONFLICT DO NOTHING`:sql`DELETE FROM pinned_groups WHERE owner_id=${req.userId!} AND group_id=${id}`)
 res.json({ok:true})
})
export default router;
