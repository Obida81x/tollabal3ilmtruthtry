import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "./ui/button";
import { replaceLocalToken } from "@/lib/auth";
// بداية خيارات Google. تظهر فقط عند إعداد الخدمة على الخادم.
export function GoogleOptions({
  mode,
  onMeet,
}: {
  mode: "link" | "login" | "meet";
  onMeet?: (url: string) => void;
}) {
  const [busy, set] = useState(false),
    [msg, note] = useState("");
  const { data } = useQuery({
    queryKey: ["google-options"],
    queryFn: async () => {
      const r = await fetch("/api/google/options");
      if (!r.ok) return null;
      return r.json() as Promise<{ login: boolean; meet: boolean }>;
    },
  });
  if(mode==="login"&&data?.login&&/TollabMobile/.test(navigator.userAgent))return <a className="block text-sm underline py-2" href="https://tollabal3ilmtruthtry-api-server.vercel.app/register?browser=1">التسجيل عبر Google في المتصفح ثم الدخول هنا باسم المستخدم وكلمة مرور المنصة</a>
  if (
    !data?.[mode === "meet" ? "meet" : "login"] ||
    (mode !== "meet" && /TollabMobile/.test(navigator.userAgent))
  )
    return null;
  async function run(action: string) {
    if (busy) return;
    note("");
    set(true);
    try {
      const r = await fetch("/api/google/" + action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ link: mode === "link" }),
      });
      if (!r.ok) {
        note(r.status === 429 ? "محاولات كثيرة. انتظر 15 دقيقة قبل المحاولة مجددًا."
          : r.status === 401 ? "انتهت الجلسة. سجّل الدخول مجددًا قبل ربط Google."
          : r.status === 403 ? "رفض الخادم الطلب. افتح الموقع مباشرة في المتصفح. (403)"
          : "تعذّر بدء طلب Google. رمز الاستجابة " + r.status);
        return;
      }
      if (!r.headers.get("content-type")?.includes("application/json")) {
        note("وصل رد غير متوقع. افتح الموقع مباشرة في المتصفح ثم حدّث الصفحة.");
        return;
      }
      const result = await r.json();
      if (action === "meet") onMeet?.(result.url);
      else if (action === "unlink") note("تم فصل حساب Google");
      else {
        if (mode === "login") replaceLocalToken();
        window.location.assign(result.url);
      }
    } catch {
      note("لم يكتمل الاتصال بخدمة Google. تحقق من الإنترنت وافتح الموقع في المتصفح.");
    } finally {
      set(false);
    }
  }
  const status = new URLSearchParams(location.search).get("google");
  return (
    <div className="flex flex-wrap gap-2 my-2">
      <Button
        variant="outline"
        type="button"
        disabled={busy}
        onClick={() => run(mode === "meet" ? "meet" : "start")}
      >
        {busy
          ? "…"
          : mode === "meet"
            ? "إنشاء رابط Google Meet"
            : mode === "link"
              ? "ربط حساب Google بنفس البريد"
              : "المتابعة باستخدام Google"}
      </Button>
      {mode === "link" && (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => run("unlink")}
        >
          فصل Google
        </Button>
      )}
      <span role="status">
        {msg ||
          (status==="switch"?"حساب Google غير مسجل. سجّل الخروج أولًا لإنشاء حساب جديد.":status==="unlinked"?"لديك حساب بهذا البريد. ادخل بكلمة مرور المنصة ثم اربط Google من ملفك الشخصي.":status === "failed"
            ? "لم يكتمل التحقق من Google. أعد المحاولة من نفس المتصفح واسمح بملفات تعريف الارتباط."
            : status === "linked"
              ? "تم الربط"
              : "")}
      </span>
    </div>
  );
}
// نهاية خيارات Google
