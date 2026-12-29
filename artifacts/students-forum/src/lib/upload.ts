import { customFetch } from "@workspace/api-client-react";

export type UploadResult = {
  objectPath: string;
  url: string;
  kind: "image" | "video" | "audio";
  contentType: string;
};

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

export async function uploadMedia(file: File): Promise<UploadResult> {
  const fd = new FormData();
  fd.append("file", file);
  // بداية رفع الوسائط: نستخدم هوية العضو نفسها للمتصفح والجوال ونترك توليد حدود النموذج للمتصفح.
  return customFetch<UploadResult>(`${API_BASE}/storage/uploads`, {
    method: "POST",
    body: fd,
  });
  // نهاية رفع الوسائط
}

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
