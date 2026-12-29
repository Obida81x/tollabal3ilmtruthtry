import { Router, type RequestHandler } from "express";
import multer from "multer";
import { uploadBuffer, streamObject } from "../lib/objectStorage";
import { requireUser } from "../lib/auth";
import { inspectMedia, maxBytes } from "../lib/media";

const router = Router();

// بداية حدود الرفع: ملف واحد بلا حقول إضافية، وحد للتزامن لحماية ذاكرة الخادم.
const receive = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxBytes, files: 1, fields: 0, parts: 2 },
}).single("file");
let activeUploads = 0;
export const handleUpload: RequestHandler = (req, res, next) => {
  if (activeUploads >= 2) {
    res
      .set("Retry-After", "10")
      .status(503)
      .json({ error: "Try uploading later." });
    return;
  }
  activeUploads++;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    activeUploads--;
  };
  res.once("close", release);
  res.once("finish", release);
  receive(req, res, (err: unknown) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ error: "Maximum upload size is 50 MB." });
      return;
    }
    res.status(400).json({ error: "Invalid file upload." });
  });
};
// نهاية حدود الرفع

// بداية التحقق: نرفض الملف غير المتطابق قبل نقله إلى التخزين الخارجي.
router.post("/storage/uploads", requireUser, handleUpload, async (req, res) => {
  if (!req.file?.size) {
    res.status(400).json({ error: "A non-empty file is required." });
    return;
  }
  const media = await inspectMedia(req.file.buffer, req.file.mimetype);
  if (!media) {
    res.status(415).json({ error: "Unsupported or mismatched media type." });
    return;
  }
  try {
    const result = await uploadBuffer(
      req.file.buffer,
      media.mime,
      media.extension,
    );
    res
      .status(201)
      .json({ ...result, kind: media.kind, contentType: media.mime });
  } catch {
    req.log?.error("Upload failed");
    res.status(502).json({ error: "Upload unavailable." });
  }
});
// نهاية التحقق

router.get("/storage/objects/*splat", async (req, res) => {
  await streamObject(req.path.replace(/^\/storage/, ""), res);
});

export default router;
