import { Router } from "express";
import { requireUser } from "../lib/auth";
import { inspectMedia } from "../lib/media";
import { handleUpload } from "./storage";
import { assetKey, saveAsset, allowedAsset, unseal } from "../lib/room-assets";
import { allow, tooMany } from "../lib/limits";
const router = Router();
// بداية وسائط المحادثات. لا نسمح بتمرير روابط من خارج التطبيق.
router.post("/room-media", requireUser, handleUpload, async (req, res) => {
  if (!req.file?.size || req.file.size > 4 * 1024 * 1024) {
    res.sendStatus(413);
    return;
  }
  if (!(await allow("room-media", String(req.userId), 30, 900)))
    return tooMany(res);
  const media = await inspectMedia(req.file.buffer, req.file.mimetype);
  if (!media) {
    res.sendStatus(415);
    return;
  }
  try {
    res
      .status(201)
      .json(await saveAsset(req.userId!, req.file.buffer, media.mime));
  } catch {
    res.sendStatus(502);
  }
});
router.get("/room-media/:id", requireUser, async (req, res) => {
  const key = assetKey.safeParse(req.params.id);
  if (!key.success || !key.data) {
    res.sendStatus(404);
    return;
  }
  const row = await allowedAsset(key.data, req.userId!);
  if (!row) {
    res.sendStatus(404);
    return;
  }
  try {
    const url = new URL(row.src);
    if (
      url.origin !== "https://res.cloudinary.com" ||
      !url.pathname.includes("/raw/upload/")
    )
      throw Error();
    const remote = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (!remote.ok) throw Error();
    const bytes = unseal(Buffer.from(await remote.arrayBuffer()), row.secret);
    res.set({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Type": row.mime,
      "Accept-Ranges": "bytes",
    });
    const ranges = req.range(bytes.length);
    if (ranges === -1) {
      res.set("Content-Range", "bytes */" + bytes.length).sendStatus(416);
      return;
    }
    if (
      Array.isArray(ranges) &&
      ranges.type === "bytes" &&
      ranges.length === 1
    ) {
      const { start, end } = ranges[0]!;
      res
        .status(206)
        .set("Content-Range", `bytes ${start}-${end}/${bytes.length}`)
        .send(bytes.subarray(start, end + 1));
      return;
    }
    res.send(bytes);
  } catch {
    res.sendStatus(502);
  }
});
export default router;
