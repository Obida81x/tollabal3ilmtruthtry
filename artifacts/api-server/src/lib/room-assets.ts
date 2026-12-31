import { run } from "@workspace/db";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { z } from "zod";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { uploadBuffer } from "./objectStorage";
// بداية المرفقات. يحتفظ الخادم بمفتاح مستقل لكل ملف، ولا يُعاد رابط التخزين للمستخدم.
export const assetKey = z.string().uuid().nullish();
export function seal(bytes: Buffer) {
  const key = randomBytes(32),
    iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([
    iv,
    cipher.update(bytes),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  return { secret: key.toString("base64"), data };
}
export function unseal(data: Buffer, secret: string) {
  const cipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(secret, "base64"),
    data.subarray(0, 12),
  );
  cipher.setAuthTag(data.subarray(-16));
  return Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]);
}
export async function saveAsset(user: number, bytes: Buffer, mime: string) {
  const id = randomUUID(),
    { secret, data } = seal(bytes);
  const { url } = await uploadBuffer(data, "application/octet-stream", "bin");
  await run(db,
    sql`INSERT INTO room_assets(id,owner_id,src,secret,mime) VALUES(${id},${user},${url},${secret},${mime})`,
  );
  return { id, mime };
}
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export async function claim(tx: Tx, id: string, me: number) {
  const row = await run(tx,
    sql`SELECT id FROM room_assets WHERE id=${id} AND owner_id=${me} AND created_at>now()-interval 1 DAY FOR UPDATE`,
  );
  if (!row.rows.length) return false;
  return !(
    await run(tx,
      sql`SELECT 1 FROM chat_messages WHERE asset_id=${id} UNION ALL SELECT 1 FROM direct_messages WHERE asset_id=${id}`,
    )
  ).rows.length;
}
export async function allowedAsset(id: string, me: number) {
  const result =
    await run(db,sql`SELECT a.src,a.secret,a.mime FROM room_assets a JOIN users u ON u.id=${me} AND u.is_active WHERE a.id=${id} AND (
 EXISTS(SELECT 1 FROM chat_messages m JOIN chat_groups g ON g.id=m.group_id WHERE m.asset_id=a.id AND (u.gender=g.gender OR u.is_main_admin))
 OR EXISTS(SELECT 1 FROM direct_messages d JOIN users p ON p.id=CASE WHEN d.sender_id=u.id THEN d.recipient_id ELSE d.sender_id END
 WHERE d.asset_id=a.id AND u.id IN(d.sender_id,d.recipient_id) AND d.section=u.gender AND p.gender=u.gender AND p.is_active AND NOT EXISTS (SELECT 1 FROM member_blocks WHERE (owner_id=u.id AND peer_id=p.id) OR (owner_id=p.id AND peer_id=u.id))))`);
  return result.rows[0] as
    | { src: string; secret: string; mime: string }
    | undefined;
}
// نهاية التحقق من حق عرض الملف
