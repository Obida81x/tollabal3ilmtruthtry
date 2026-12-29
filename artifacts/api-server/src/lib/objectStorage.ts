import crypto from "node:crypto";

export type UploadResult = {
  objectPath: string;
  url: string;
};

function parseCloudinaryUrl(): {
  apiKey: string;
  apiSecret: string;
  cloudName: string;
} | null {
  const raw = process.env.CLOUDINARY_URL;
  if (!raw) return null;
  const match = raw.match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/);
  if (!match) return null;
  return { apiKey: match[1], apiSecret: match[2], cloudName: match[3] };
}

export async function uploadBuffer(
  buffer: Buffer,
  contentType: string,
  extension: string,
): Promise<UploadResult> {
  const creds = parseCloudinaryUrl();
  if (!creds) {
    throw new Error(
      "File uploads require CLOUDINARY_URL to be set. " +
        "Please add it to your environment variables on Render.",
    );
  }

  const { apiKey, apiSecret, cloudName } = creds;

  const resourceType = contentType==="application/octet-stream"?"raw":
    contentType.startsWith("video/") || contentType.startsWith("audio/")
      ? "video"
      : "image";

  const timestamp = Math.floor(Date.now() / 1000);

  // Cloudinary signature: sort params alphabetically, append secret
  const signature = crypto
    .createHash("sha1")
    .update(`timestamp=${timestamp}${apiSecret}`)
    .digest("hex");

  // Cloudinary upload endpoint requires multipart/form-data (not JSON)
  const uploadUrl = `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`;

  const form = new FormData();
  // بداية نقل الملف: نتجنب تضخيم الذاكرة بترميز Base64 أو مشاركة اسمه الأصلي.
  const id = crypto.randomUUID();
  const file = new Blob([new Uint8Array(buffer)], { type: contentType });
  form.append("file", file, id + "." + extension);
  form.append("api_key", apiKey);
  form.append("timestamp", String(timestamp));
  form.append("signature", signature);

  const response = await fetch(uploadUrl, {
    method: "POST",
    body: form,
    redirect: "error",
    signal: AbortSignal.timeout(90_000),
  });

  // بداية معالجة الفشل: قد يحتوي رد المزود على رابط خاص أو بيانات توقيع.
  if (!response.ok) {
    throw new Error(`Cloudinary upload failed (${response.status})`);
  }

  // نهاية معالجة الفشل
  const data = (await response.json()) as {
    secure_url: string;
    public_id: string;
  };

  // نقبل فقط رابط الوسائط الآمن الصادر عن حساب التخزين المتوقع.
  const location = new URL(data.secure_url);
  if (
    location.origin !== "https://res.cloudinary.com" ||
    location.username ||
    location.password ||
    !location.pathname.startsWith(`/${cloudName}/${resourceType}/upload/`)
  ) {
    throw new Error("Invalid media URL");
  }
  // نهاية نقل الملف
  return {
    objectPath: `/objects/cloudinary/${id}.${extension}`,
    url: location.href,
  };
}

export async function streamObject(
  _objectPath: string,
  res: import("express").Response,
): Promise<void> {
  res.status(404).json({ error: "Object not found" });
}
