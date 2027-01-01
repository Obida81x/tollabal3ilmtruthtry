import { useEffect, useState } from "react";
import { Link } from "wouter";
import { MonitorDown } from "lucide-react";
import { FiSmartphone as Smartphone, FiDownload as Download, FiShare as Share, FiExternalLink as ExternalLink } from "react-icons/fi";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { LanguageToggle } from "@/components/LanguageToggle";
import { GeometricPattern } from "@/components/Pattern";
import { useTranslation } from "@/lib/i18n";
import { useSEO } from "@/hooks/use-seo";
type Store = { name: string; url: string; enabled: boolean };
type InstallEvent = Event & { prompt: () => Promise<void> };
let pending: InstallEvent | null = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  pending = e as InstallEvent;
  window.dispatchEvent(new Event("installready"));
});
window.addEventListener("appinstalled", () => {
  pending = null;
  window.dispatchEvent(new Event("installready"));
});
// بداية صفحة التنزيل العامة. التحميل المباشر مستقل عن إعدادات المتاجر.
export default function DownloadPage() {
  const { lang, t } = useTranslation(),
    ar = lang === "ar";
  // نعرض خطوات آيفون أولاً على أجهزة Apple ولا نعرض عليها ملف أندرويد.
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & {standalone?: boolean}).standalone === true;
  const [stores, set] = useState<Store[]>([]);
  const [install, update] = useState(pending);
  useSEO({
    titleAr: "تحميل تطبيق مجتمع طلبة العلم للأندرويد وتثبيته على آيفون",
    titleEn: "Download our app | Tollab",
    descAr: "نزّل تطبيق مجتمع طلبة العلم للأندرويد بصيغة APK، أو اتبع خطوات إضافة تطبيق الويب إلى شاشة آيفون وآيباد من Safari.",
    descEn: "Install the app on your phone.",
    path: "/download",
  });
  useEffect(() => {
    const listener = () => update(pending);
    window.addEventListener("installready", listener);
    fetch("/api/app/stores")
      .then((r) => r.json())
      .then((s) => {
        if (Array.isArray(s)) set(s);
      })
      .catch(() => {});
    return () => window.removeEventListener("installready", listener);
  }, []);
  return (
    <main className="mx-auto max-w-4xl px-5 pb-14">
      <header className="flex items-center justify-between py-6">
        <Link href="/">
          <Logo />
        </Link>
        <LanguageToggle />
      </header>
      <section className="relative overflow-hidden rounded-3xl bg-primary px-6 py-10 text-center text-primary-foreground">
        <div className="pointer-events-none absolute inset-0 brightness-[3]">
          <GeometricPattern opacity={0.24} />
        </div>
        <div className="relative">
          <img
            className="mx-auto rounded-2xl shadow-xl ring-1 ring-white/20"
            width="80"
            height="80"
            src="/icon-192.png?v=2"
            alt=""
          />
          <h1
            className="mt-5 text-4xl font-bold"
            style={{ fontFamily: "var(--app-font-serif)" }}
          >
            {t("nav.download")}
          </h1>
          <p className="mt-3 leading-8">
            {ar
              ? "تابع مجالسك وكتبك وحلقاتك بحسابك الحالي من أي جهاز."
              : "Access your sessions, books and circles with your existing account."}
          </p>
        </div>
      </section>
      <div className={apple ? "mt-5 grid gap-4" : "mt-5 grid gap-4 sm:grid-cols-2"}>
        {!apple && (
        <section className="rounded-2xl border bg-card p-6 space-y-4">
          <h2 className="flex gap-2 items-center text-xl font-bold">
            <Smartphone /> Android
          </h2>
          <p className="text-muted-foreground text-sm">
            Android 8+ · APK · 1.5.0
          </p>
          <Button asChild className="w-full gap-2">
            <a href="/Tollab.apk?v=6" download>
              <Download />
              {ar ? "تحميل مباشر" : "Download APK"}
            </a>
          </Button>
          <p className="text-sm leading-7">
            {ar
              ? "افتح الملف بعد التنزيل. إذا كان التطبيق مثبتًا، اختر «تحديث» بدون حذف النسخة السابقة. اسمح بالإشعارات عند فتح التطبيق."
              : "Open the APK and choose Update if already installed. Keep the previous installation and allow notifications when prompted."}
          </p>
          <a className="text-sm underline" href="/Tollab.apk.sha256?v=6">
            SHA-256
          </a>
        </section>)}
        <section className="rounded-2xl border bg-card p-6 space-y-4" id="iphone">
          <h2 className="flex gap-2 items-center text-xl font-bold">
            <Share /> iPhone & iPad
          </h2>
          {apple && standalone ? (
            <p>{ar ? "أنت تستخدم تطبيق الويب الآن." : "You’re using the web app."}</p>
          ) : (
            <>
              <p className="text-muted-foreground text-sm">
                {ar ? "أضف تطبيق الويب مجانًا من Safari واستخدم حسابك الحالي." : "Add the free web app in Safari and use your existing account."}
              </p>
              <ol className="space-y-3 list-decimal ps-5">
                {(ar ? [
                  "افتح هذه الصفحة على آيفون أو آيباد في Safari.",
                  "اضغط «مشاركة» (مربع بسهم للأعلى). إذا لم يظهر، افتح قائمة المزيد أولًا.",
                  "اختر «إضافة إلى الشاشة الرئيسية». إذا لم تجدها، اضغط «تعديل الإجراءات» وأضفها.",
                  "فعّل «فتح كتطبيق ويب» إذا ظهر، واضغط «إضافة».",
                  "افتح أيقونة «طلبة العلم» وسجّل الدخول بحسابك."
                ] : [
                  "Open this page in Safari on your iPhone or iPad.",
                  "Tap Share (the square with an up arrow). Open More first if needed.",
                  "Choose Add to Home Screen. If missing, add it under Edit Actions.",
                  "Turn on Open as Web App if shown, then tap Add.",
                  "Open Tollab from your Home Screen and sign in."
                ]).map(step => <li key={step}>{step}</li>)}
              </ol>
            </>
          )}
          <Button asChild className="w-full">
            <Link href="/">{ar ? "فتح مجتمع طلبة العلم" : "Open Tollab"}</Link>
          </Button>
          <p className="text-xs text-muted-foreground leading-6">
            {ar ? "إشعارات الخلفية غير متاحة حاليًا في نسخة الويب على آيفون." : "Background notifications aren’t available yet in the iPhone web app."}
          </p>
        </section>
      </div>
      <div className="flex flex-wrap justify-center gap-3 my-6">
        {!apple && install && (
          <Button
            onClick={() => {
              void install.prompt();
              pending = null;
              update(null);
            }}
          >
            <MonitorDown />
            {ar ? "تثبيت تطبيق الويب" : "Install web app"}
          </Button>
        )}
        {stores.map((s, i) => (
          <Button key={i} variant="outline" asChild>
            <a target="_blank" rel="noopener noreferrer" href={s.url}>
              {s.name}
              <ExternalLink />
            </a>
          </Button>
        ))}
      </div>
      <p className="text-center text-sm text-muted-foreground">
        {ar
          ? "تحتاج اتصالاً بالإنترنت لتصفح المحتوى."
          : "An internet connection is needed to view content."}
      </p>
      <Link className="block text-center mt-5 underline" href="/">
        {ar ? "العودة للموقع" : "Back to site"}
      </Link>
    </main>
  );
}
// نهاية صفحة التنزيل
type RequestRow = {
  id: number;
  request: number;
  username: string;
  gender: string;
  target: string;
  reason: string;
};
async function manage(path: string, data?: unknown) {
  const r = await fetch(
    "/api/management/" + path,
    data
      ? {
          method: path === "stores" ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  if (!r.ok) throw Error();
  return r.json();
}
// بداية لوحة المتاجر ومراجعة طلبات التصحيح
export function AppManagement() {
  const [list, set] = useState<Store[] | null>(null),
    [requests, rows] = useState<RequestRow[]>([]),
    [status, message] = useState("");
  const failed = () =>
    message("تعذر إتمام العملية. تأكد من صلاحياتك والروابط ثم حدّث الصفحة.");
  useEffect(() => {
    manage("stores").then(set).catch(failed);
    manage("gender").then(rows).catch(failed);
  }, []);
  function change(i: number, value: Partial<Store>) {
    set(
      (prev) => prev && prev.map((x, k) => (i === k ? { ...x, ...value } : x)),
    );
    message("تغييرات غير محفوظة");
  }
  return (
    <div dir="rtl" className="space-y-5 rounded-xl border bg-card p-5">
      <h2 className="text-xl">متاجر التطبيقات</h2>
      <p>أضف رابط صفحة التطبيق الرسمية. تظهر الروابط المفعّلة فقط بعد الحفظ.</p>
      {list && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            manage("stores", list)
              .then((v) => {
                set(v);
                message("تم حفظ الروابط");
              })
              .catch(failed);
          }}
        >
          {list.map((s, i) => (
            <fieldset
              className="grid gap-3 border p-3 rounded-xl sm:grid-cols-2"
              key={i}
            >
              <input
                className="border rounded p-2 min-w-0"
                aria-label="اسم المتجر"
                required
                maxLength={50}
                value={s.name}
                onChange={(e) => change(i, { name: e.target.value })}
              />
              <input
                className="border rounded p-2 min-w-0"
                aria-label="رابط المتجر"
                dir="ltr"
                type="url"
                pattern="https://.+"
                required
                maxLength={1024}
                placeholder="https://"
                value={s.url}
                onChange={(e) => change(i, { url: e.target.value })}
              />
              <label>
                <input
                  type="checkbox"
                  checked={s.enabled}
                  onChange={(e) => change(i, { enabled: e.target.checked })}
                />{" "}
                إظهار للزوار
              </label>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  set(list.filter((_, k) => i !== k));
                  message("اضغط حفظ لتأكيد الحذف");
                }}
              >
                حذف
              </Button>
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            {["Google Play", "App Store", "متجر آخر"].map((n) => (
              <Button
                key={n}
                type="button"
                disabled={list.length >= 20}
                variant="outline"
                onClick={() =>
                  set([
                    ...list,
                    {
                      name: n === "متجر آخر" ? "" : n,
                      url: "",
                      enabled: false,
                    },
                  ])
                }
              >
                + {n}
              </Button>
            ))}
            <Button>حفظ الروابط</Button>
          </div>
        </form>
      )}
      <p role="status">{status}</p>
      <h2 className="text-xl">طلبات تصحيح الجنس</h2>
      {!requests.length && <p>لا توجد طلبات ظاهرة.</p>}
      {requests.map((r) => (
        <div key={r.request} className="flex flex-wrap gap-3 items-center">
          <bdi>{r.username}</bdi> طلب التغيير إلى{" "}
          {r.target === "male" ? "ذكر" : "أنثى"}
          <p
            className="w-full whitespace-pre-wrap break-words rounded-lg bg-muted p-3"
            dir="auto"
          >
            {r.reason || "طلب قديم بلا سبب. اطلب من العضو إعادة التقديم."}
          </p>
          {[true, false].map((approve) => (
            <Button
              key={String(approve)}
              disabled={approve && !r.reason}
              onClick={() => {
                if (
                  confirm(
                    approve
                      ? "تأكيد التغيير وإنهاء جلسات العضو؟"
                      : "رفض الطلب؟",
                  )
                )
                  manage("gender", { id: r.id, request: r.request, approve })
                    .then(() => {
                      rows((v) => v.filter((x) => x.request !== r.request));
                      message("تمت المراجعة");
                    })
                    .catch(failed);
              }}
            >
              {approve ? "قبول" : "رفض"}
            </Button>
          ))}
        </div>
      ))}
    </div>
  );
}
export function GenderRequest({ gender }: { gender: string }) {
  const [open, toggle] = useState(false),
    [reason, edit] = useState(""),
    [busy, wait] = useState(false),
    [msg, status] = useState("");
  const target = gender === "male" ? "female" : "male";
  return (
    <div className="w-full space-y-2">
      <Button
        variant="outline"
        type="button"
        size="sm"
        disabled={busy}
        onClick={() => toggle(!open)}
      >
        {open ? "إلغاء" : "طلب تصحيح الجنس"}
      </Button>
      {open && (
        <div className="space-y-2">
          <label>
            سبب التصحيح إلى {target === "male" ? "ذكر" : "أنثى"} (10 أحرف على
            الأقل)
            <textarea
              className="w-full border rounded-xl p-3 bg-background"
              rows={4}
              maxLength={1000}
              value={reason}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <p className="text-sm">
            اشرح الخطأ للمشرف الرئيسي. لا ترفق وثائق أو بيانات حساسة. لن يتغير
            القسم إلا بعد الموافقة.
          </p>
          <Button
            type="button"
            disabled={
              busy || reason.trim().length < 10 || !/[\p{L}]/u.test(reason)
            }
            onClick={async () => {
              wait(true);
              status("");
              const r = await fetch("/api/profile/gender-request", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ gender: target, reason }),
              }).catch(() => null);
              wait(false);
              if (r?.ok) {
                toggle(false);
                edit("");
                status("طلبك بانتظار المراجعة");
              } else
                status(
                  r?.status === 409
                    ? "يوجد طلب قيد المراجعة أو تغيّر القسم بالفعل."
                    : "تعذّر إرسال الطلب. حاول لاحقاً.",
                );
            }}
          >
            إرسال للمراجعة
          </Button>
        </div>
      )}
      <p role="status">{msg}</p>
    </div>
  );
}
// نهاية مراجعة الطلبات
