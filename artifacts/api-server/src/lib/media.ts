import { fileTypeFromBuffer } from "file-type";

// بداية سياسة الوسائط: لا نعتمد على اسم الملف أو نوع المتصفح لتحديد امتداد التخزين.
export const maxBytes = 50 * 1024 * 1024;
const formats = new Map([
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["webp", "image/webp"],
  ["gif", "image/gif"],
  ["mp4", "video/mp4"],
  ["webm", "video/webm"],
  ["mov", "video/quicktime"],
  ["ogv", "video/ogg"],
  ["mkv", "video/x-matroska"],
  ["avi", "video/vnd.avi"],
  ["mp3", "audio/mpeg"],
  ["wav", "audio/wav"],
  ["ogg", "audio/ogg"],
  ["opus", "audio/ogg"],
  ["m4a", "audio/mp4"],
  ["aac", "audio/aac"],
]);
const aliases = new Map([
  ["video/matroska", "video/x-matroska"],
  ["image/jpg", "image/jpeg"],
  ["video/avi", "video/vnd.avi"],
  ["video/x-msvideo", "video/vnd.avi"],
  ["audio/mp3", "audio/mpeg"],
  ["audio/wave", "audio/wav"],
  ["audio/x-wav", "audio/wav"],
  ["audio/x-m4a", "audio/mp4"],
]);

// نقرأ بصمة المحتوى قبل الاتصال بالمزود. فحص البصمة لا يغني عن فك ترميز الملف لدى المزود.
export async function inspectMedia(buffer: Buffer, declared: string) {
  if (!buffer.length || buffer.length > maxBytes) return null;
  const detected = await fileTypeFromBuffer(buffer).catch(() => undefined);
  if (!detected) return null;
  const base = declared.split(";")[0]!.trim().toLowerCase();
  const requested = aliases.get(base) ?? base;
  let mime = formats.get(detected.ext);
  // قد يستخدم مسجل الصوت في المتصفح حاوية WebM أو MP4 نفسها التي يستخدمها الفيديو.
  if (detected.ext === "webm" && requested === "audio/webm") mime = requested;
  if (detected.ext === "mp4" && requested === "audio/mp4") mime = requested;
  if (!mime || mime !== requested) return null;
  return { mime, extension: detected.ext, kind: mime.split("/")[0] };
}
// نهاية سياسة الوسائط
