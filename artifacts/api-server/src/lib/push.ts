// بداية التنبيهات. لا تخرج بيانات الحساب أو الرسالة إلى مزود الإشعارات.
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { GoogleAuth } from "google-auth-library";
import { z } from "zod";
import type { RequestHandler } from "express";
import { allow, tooMany } from "./limits";

const body = z
  .object({ token: z.string().regex(/^[A-Za-z0-9_:-]{32,512}$/) })
  .strict();
export const subscribe: RequestHandler = async (req, res) => {
  if (!req.authHash || !req.userId) {
    res.sendStatus(401);
    return;
  }
  if (!process.env.FCM_PROJECT_ID) {
    res.sendStatus(503);
    return;
  }
  const parsed = body.safeParse(req.body);
  if (!parsed.success) {
    res.sendStatus(400);
    return;
  }
  if (!(await allow("push", String(req.userId), 40))) return tooMany(res);
  const token = parsed.data.token;
  const saved = await db.transaction(async (tx) => {
    const session = (
      await tx.execute(
        sql`SELECT id FROM user_tokens WHERE token_hash=${req.authHash!} AND user_id=${req.userId!} AND expires_at>now() FOR UPDATE`,
      )
    ).rows[0];
    if (!session) return false;
    await tx.execute(
      sql`DELETE FROM mobile_push WHERE device_token=${token} AND session_id<>${session.id}`,
    );
    await tx.execute(
      sql`INSERT INTO mobile_push(session_id,device_token) VALUES(${session.id},${token}) ON CONFLICT(session_id) DO UPDATE SET device_token=excluded.device_token WHERE mobile_push.device_token<>excluded.device_token`,
    );
    return true;
  });
  res.sendStatus(saved ? 204 : 401);
};

let auth: GoogleAuth | undefined;
export async function notifyDevices(
  sender: number,
  target: { peer: number } | { group: number },
) {
  const project = process.env.FCM_PROJECT_ID;
  if (!project) return;
  try {
    const audience =
      "peer" in target
        ? sql`u.id=${target.peer}`
        : sql`EXISTS(SELECT 1 FROM chat_groups g WHERE g.id=${target.group} AND g.gender=u.gender)`;
    const devices =
      await db.execute(sql`SELECT p.device_token FROM mobile_push p JOIN user_tokens s ON s.id=p.session_id
 JOIN users u ON u.id=s.user_id JOIN users a ON a.id=${sender} AND a.gender=u.gender AND a.is_active
 WHERE s.expires_at>now() AND u.is_active AND u.id<>a.id AND ${audience}
 AND NOT EXISTS(SELECT 1 FROM member_blocks WHERE (owner_id=u.id AND peer_id=a.id) OR (owner_id=a.id AND peer_id=u.id))`);
    if (!devices.rows.length) return;
    auth ??= new GoogleAuth({
      scopes: ["https://www.googleapis.com/auth/firebase.messaging"],
    });
    const access = await auth.getAccessToken();
    if (!access) return;
    const queue = devices.rows;
    await Promise.all(
      Array.from({ length: Math.min(6, queue.length) }, async () => {
        while (queue.length) {
          const token = queue.pop()!.device_token;
          try {
            const response = await fetch(
              "https://fcm.googleapis.com/v1/projects/" +
                encodeURIComponent(project) +
                "/messages:send",
              {
                method: "POST",
                signal: AbortSignal.timeout(8000),
                headers: {
                  Authorization: "Bearer " + access,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  message: {
                    token,
                    data: { event: "refresh" },
                    android: {
                      priority: "HIGH",
                      collapse_key: "messages",
                      ttl: "300s",
                    },
                  },
                }),
              },
            );
            if (response.status === 404) {
              const error = (await response.json()) as {
                error?: { details?: { errorCode?: string }[] };
              };
              if (
                error.error?.details?.some(
                  (d) => d.errorCode === "UNREGISTERED",
                )
              )
                await db.execute(
                  sql`DELETE FROM mobile_push WHERE device_token=${token}`,
                );
            } else if (!response.ok) console.warn("FCM", response.status);
          } catch {
            console.warn("FCM delivery failed");
          }
        }
      }),
    );
  } catch {
    console.warn("FCM unavailable");
  }
}
// نهاية الإشعارات. لا يؤثر تعطل الخدمة على حفظ الرسائل.
