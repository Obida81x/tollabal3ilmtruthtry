import { useState, useEffect, useRef } from "react";
import { Mic, Square, Send, ImagePlus, X, LoaderCircle } from "lucide-react";
import { customFetch } from "@workspace/api-client-react";
import { uploadMedia } from "@/lib/upload";
// بداية مشاركة الرابط دون تسريب رابط ملف الوسائط
export function Share({ path }: { path: string }) {
  const [copy, set] = useState("");
  async function share() {
    const url = new URL(path, location.origin).href;
    try {
      if (navigator.share) {
        await navigator.share({ title: "مجتمع طلبة العلم", url });
        return;
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      set("تم النسخ");
      setTimeout(() => set(""), 2100);
    } catch {
      window.prompt("انسخ رابط المشاركة", url);
    }
  }
  return (
    <button
      type="button"
      aria-label="مشاركة"
      onClick={share}
      className="inline-flex items-center justify-center gap-1 p-2 rounded-full hover:bg-primary/10"
    >
      <Send size={18} />
      {copy}
    </button>
  );
}
export type FileInfo = {
  id?: string;
  url?: string;
  kind: string;
  mime?: string;
};
export function Media({ src, kind }: { src: string; kind: string }) {
  if (kind === "image")
    return (
      <img
        loading="lazy"
        src={src}
        alt="صورة مرفقة"
        className="rounded-2xl max-h-[55dvh] object-contain max-w-full mx-auto"
      />
    );
  if (kind === "video")
    return (
      <video
        src={src}
        playsInline
        controls
        preload="metadata"
        className="rounded-2xl w-full max-h-[55dvh] bg-black"
      />
    );
  return (
    <audio
      controls
      preload="none"
      src={src}
      className="block w-64 max-w-full h-11"
    />
  );
}
export function Attach({
  audio = true,
  room = false,
  onChange,
  disabled = false,
  onBusy,
}: {
  audio?: boolean;
  room?: boolean;
  onChange: (f: FileInfo | null) => void;
  disabled?: boolean;
  onBusy: (v: boolean) => void;
}) {
  const [busy, wait] = useState(false),
    [record, rec] = useState(false),
    [err, note] = useState(""),
    [preview, show] = useState(""),
    [kind, type] = useState(""),
    [pending, hold] = useState<File>(),
    [sec, clock] = useState(0);
  const picker = useRef<HTMLInputElement>(null),
    mr = useRef<MediaRecorder | null>(null),
    live = useRef(true),
    native = useRef("");
  const run = (v: boolean) => {
    wait(v);
    onBusy(v);
  };
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      const r = mr.current;
      if (r) {
        r.onstop = null;
        if (r.state !== "inactive") r.stop();
        r.stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(() => {
    if (!record) return;
    const start = Date.now(),
      h = setInterval(() => {
        const n = Math.floor((Date.now() - start) / 1000);
        clock(n);
        if (n >= 180 && mr.current?.state === "recording") mr.current.stop();
      }, 500);
    return () => clearInterval(h);
  }, [record]);
  async function pick(file: File) {
    if (!live.current) return;
    note("");
    run(true);
    try {
      if (!audio && file.type.startsWith("audio/")) {
        note("نشر الفوائد الصوتية متاح للإخوة فقط");
        return;
      }
      if (!file.size || file.size > (room ? 4 : 50) * 1024 * 1024) {
        hold(undefined);
        note(
          room
            ? "اختر ملفًا غير فارغ حتى ٤ ميغابايت. قصّر الفيديو أو قلّل حجمه."
            : "اختر ملفًا غير فارغ حتى ٥٠ ميغابايت",
        );
        return;
      }
      hold(file);
      let result: FileInfo;
      if (room) {
        const data = new FormData();
        data.append("file", file);
        const item = await customFetch<{ id: string; mime: string }>(
          "/api/room-media",
          { method: "POST", body: data },
        );
        result = { ...item, kind: item.mime.split("/")[0]! };
      } else result = await uploadMedia(file);
      if (!live.current) return;
      onChange(result);
      type(result.kind);
      show(URL.createObjectURL(file));
      hold(undefined);
    } catch (e) {
      if (live.current)
        note(
          (e as { status?: number }).status === 415
            ? "صيغة غير مدعومة. جرّب JPG أو MP4 أو M4A."
            : "تعذّر رفع الملف. يمكنك إعادة المحاولة.",
        );
    } finally {
      if (live.current) run(false);
    }
  }
  useEffect(() => {
    const receive = (ev: Event) => {
      const d = (ev as CustomEvent).detail;
      if (!native.current || d.id !== native.current) return;
      native.current = "";
      if (!d.data) {
        run(false);
        note(
          d.error === "permission"
            ? "اسمح للتطبيق باستخدام الميكروفون."
            : d.error === "cancel"
              ? ""
              : "تعذّر حفظ التسجيل. جرّب تسجيلًا أطول أو أرفق ملفًا.",
        );
        return;
      }
      const raw = Uint8Array.from(atob(d.data), (c) => c.charCodeAt(0));
      void pick(new File([raw], "voice.m4a", { type: "audio/mp4" }));
    };
    window.addEventListener("tollab-voice", receive);
    return () => window.removeEventListener("tollab-voice", receive);
  });
  async function voice() {
    if (mr.current) {
      if (mr.current.state === "recording") mr.current.stop();
      return;
    }
    note("");
    run(true);
    clock(0);
    if (Number(navigator.userAgent.match(/TollabMobile\/(\d+)/)?.[1]) >= 4) {
      native.current = Array.from(
        crypto.getRandomValues(new Uint8Array(16)),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
      location.href = "tollab://record/" + native.current;
      return;
    }
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!live.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
        "audio/webm",
      ].find((m) => MediaRecorder.isTypeSupported(m));
      let r: MediaRecorder;
      try {
        r = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 48000 });
        r.start();
      } catch {
        r = new MediaRecorder(stream);
        r.start();
      }
      mr.current = r;
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      r.onerror = () => {
        r.stream.getTracks().forEach((t) => t.stop());
        mr.current = null;
        run(false);
        rec(false);
        note("توقف المسجّل. حاول مجددًا.");
      };
      r.onstop = () => {
        r.stream.getTracks().forEach((t) => t.stop());
        if (!live.current || mr.current !== r) return;
        mr.current = null;
        rec(false);
        const mime = (chunks[0]?.type || r.mimeType || mimeType || "")
          .split(";")[0]!
          .trim()
          .toLowerCase()
          .replace(/^video\//, "audio/")
          .replace("audio/x-m4a", "audio/mp4");
        const ext: Record<string, string> = {
          "audio/mp4": "m4a",
          "audio/webm": "webm",
          "audio/ogg": "ogg",
        };
        if (!chunks.length || !ext[mime]) {
          run(false);
          note("لم يكتمل التسجيل، حدّث التطبيق أو أرفق مقطعًا.");
          return;
        }
        void pick(new File(chunks, "voice." + ext[mime], { type: mime }));
      };
      rec(true);
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      if (!live.current) return;
      run(false);
      note(
        (e as Error).name === "NotAllowedError"
          ? "فعّل إذن الميكروفون للتطبيق أو الموقع."
          : "المسجّل غير متاح. أغلق أي مكالمة أو حدّث التطبيق أو أرفق ملف صوت.",
      );
    }
  }
  return (
    <div className="min-w-0 max-w-full">
      {preview ? (
        <div className="relative space-y-1 max-w-full p-2 rounded-xl bg-muted">
          <Media src={preview} kind={kind} />
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              show("");
              onChange(null);
            }}
            className="inline-flex gap-1 p-1 text-xs items-center"
          >
            <X size={15} /> إزالة المرفق
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1">
          <input
            ref={picker}
            type="file"
            className="hidden"
            accept={
              "image/jpeg,image/png,image/webp,video/*" +
              (audio ? ",audio/*" : "")
            }
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void pick(f);
            }}
          />
          {!record && (
            <button
              title={room ? "صورة أو فيديو أو صوت حتى ٤ ميغابايت" : "رفع وسائط"}
              aria-label="إرفاق وسائط"
              type="button"
              className="tool-dot"
              disabled={busy || disabled}
              onClick={() => picker.current?.click()}
            >
              <ImagePlus size={21} />
            </button>
          )}
          {audio && (
            <button
              data-testid="button-voice"
              aria-label={record ? "إنهاء التسجيل" : "تسجيل صوت"}
              disabled={disabled || (busy && !record)}
              className="tool-dot"
              type="button"
              onClick={voice}
            >
              {record ? (
                <Square size={17} fill="currentColor" />
              ) : busy ? (
                <LoaderCircle className="animate-spin" size={18} />
              ) : (
                <Mic size={20} />
              )}
            </button>
          )}
          {record && (
            <span className="text-xs text-red-700">جارٍ التسجيل · {sec} ث</span>
          )}
          {native.current && (
            <button
              type="button"
              onClick={() => {
                native.current = "";
                run(false);
              }}
            >
              إلغاء
            </button>
          )}
        </div>
      )}
      {err && (
        <p role="alert" className="text-destructive text-sm">
          {err}{" "}
          {pending && (
            <button
              className="underline"
              type="button"
              onClick={() => pick(pending)}
            >
              إعادة المحاولة
            </button>
          )}
        </p>
      )}
    </div>
  );
}
// نهاية الأدوات
