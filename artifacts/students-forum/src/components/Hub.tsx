import {SectionSearch, useTerm} from "@/components/SectionSearch";
import { useRef,useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, Link, useRoute } from "wouter";
import { customFetch } from "@workspace/api-client-react";
import { useAuth, useRequireAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { FiBell as Bell, FiBookmark as Bookmark, FiFlag as Flag } from "react-icons/fi";
import { BadgeCheck, ShieldBan } from "lucide-react";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { AppLayout } from "./AppLayout";
import { PostCard } from "./PostCard";
// بداية مركز العضو. تفصل مفاتيح الاستعلام بين الحسابات ولا نحفظ الرسائل محلياً.
type Kind = "user" | "post" | "comment" | "deletion";
type Badge = "official" | "scholar";
type Hub = {
  saved: number[];
  blocked: { id: number; name: string }[];
  badges: Record<number, Badge>;
  alerts: { target: number; name: string; kind: string; at: string }[];
  stamp: string;
  seen: string | null;
  deletion: number | null;
};
type Flags = { maintenance: boolean; closed: boolean };
function useFlags() {
  return useQuery({
    queryKey: ["availability"],
    queryFn: () =>
      customFetch<Flags>("/api/availability", { cache: "no-store" }),
    refetchInterval: 60000,
  });
}
let counted = false;
export function Gate({ children }: { children: ReactNode }) {
  const { user } = useAuth(),
    [path] = useLocation(),
    { data } = useFlags();
  useEffect(() => {
    if (counted) return;
    counted = true;
    void customFetch("/api/visit", { method: "POST" }).catch(() => {});
  }, []);
  const down =
    data?.maintenance &&
    !user?.isMainAdmin &&
    !["/login", "/forgot-password"].includes(path);
  if (down || (data?.closed && path === "/register"))
    return (
      <main dir="rtl" className="mx-auto max-w-lg py-24 px-6 space-y-5">
        <img src="/icon-192.png" width="72" alt="" className="rounded-2xl" />
        <h1 className="text-2xl font-semibold">
          {down ? "الموقع قيد الصيانة" : "التسجيل مغلق مؤقتًا"}
        </h1>
        <p>
          {down
            ? "نحدّث المنصة. يرجى المحاولة بعد قليل."
            : "يمكن للأعضاء الحاليين تسجيل الدخول."}
        </p>
        <Link className="underline" href="/login">
          تسجيل الدخول
        </Link>
      </main>
    );
  return <><UpdateNotice path={path}/>{children}{user&&<Incoming key={user.id} path={path}/>}</>;
}
function Incoming({path}:{path:string}){
 const {data}=useHub(true),last=useRef<string|undefined>(undefined),[href,set]=useState("")
 useEffect(()=>{
 if(!data)return
 const recent=data.alerts.find(a=>a.kind==="group"||a.kind==="dm")
 const previous=last.current
 last.current=recent?.at??""
 if(!recent||previous===undefined||recent.at<=previous||(data.seen&&recent.at<=data.seen))return
 const to=(recent.kind==="dm"?"/messages/":"/halaqah/")+recent.target
 if(to!==path)set(to)
 },[data,path])
 useEffect(()=>{if(!href)return;const timer=setTimeout(()=>set(""),4500);return()=>clearTimeout(timer)},[href])
 return href&&href!==path?<Link role="status" onClick={()=>set("")} className="fixed top-16 z-50 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground shadow-lg px-5 py-3 rounded-full whitespace-nowrap" href={href}>{href.startsWith("/messages")?"رسالة خاصة جديدة":"رسالة جديدة في حلقة"} · فتح</Link>:null
}
function useHub(poll = false) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["hub", user?.id],
    enabled: !!user,
    staleTime: 30000,
    gcTime: 0,
    refetchInterval: poll ? 16000 : false,
    retry: false,
    queryFn: ({ signal }) =>
      customFetch<Hub>("/api/hub", { signal, cache: "no-store" }),
  });
}
function useAction() {
  const qc = useQueryClient(),
    [busy, set] = useState(false),
    [note, say] = useState("");
  async function send(path: string, payload: object, success = "تم الحفظ") {
    if (busy) return false;
    set(true);
    say("");
    try {
      await customFetch(
        path === "availability" ? "/api/availability" : "/api/hub/" + path,
        {
          method: path === "availability" ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      await Promise.all(
        [
          "hub",
          "cases",
          "availability",
          ...(path === "block" || path === "admin/comment"
            ? ["inbox", "discussion"]
            : []),
        ].map((key) => qc.invalidateQueries({ queryKey: [key] })),
      );
      say(success);
      return true;
    } catch (e) {
      const status = (e as { status?: number }).status;
      say(
        status === 409
          ? "الطلب مسجّل أو تمت مراجعته."
          : status === 429
            ? "محاولات كثيرة. حاول لاحقًا."
            : "تعذر حفظ الإجراء. تحقق من الاتصال والصلاحيات.",
      );
      return false;
    } finally {
      set(false);
    }
  }
  return {
    busy,
    send,
    note: (
      <span className="text-sm break-words" role="status">
        {note}
      </span>
    ),
  };
}
export function HubLink() {
  const { data } = useHub(),
    ar = useTranslation().lang === "ar";
  const n = data?.alerts?.filter((a) => !data.seen || a.at > data.seen).length;
  return (
    <Link
      href="/hub"
      className={`flex items-center gap-2 rounded-lg p-2.5 ${n ? "bg-primary text-primary-foreground" : "text-primary bg-muted lg:bg-transparent hover:bg-muted"}`}
      aria-label={ar ? "التنبيهات والمحفوظات" : "Notifications and bookmarks"}
    >
      <Bell size={21} />
      <span className="hidden lg:inline">
        {ar ? "التنبيهات والمحفوظات" : "Notifications & saves"}
      </span>
      {!!n && (
        <b className="rounded-full bg-gold text-gold-foreground px-2 text-xs">
          {n}
        </b>
      )}
    </Link>
  );
}
export function Verified({ id }: { id: number }) {
  const badge = useHub().data?.badges?.[id];
  return badge ? (
    <span className="inline-flex items-center gap-1 mx-1 text-xs text-primary font-semibold">
      <BadgeCheck size={16} />
      {badge === "official" ? "رسمي" : "شيخ موثّق"}
    </span>
  ) : null;
}
export function Save({ id }: { id: number }) {
  const ar = useTranslation().lang === "ar";
  const saved = !!useHub().data?.saved?.includes(id),
    a = useAction();
  return (
    <span>
      <Button
        size="sm"
        variant="ghost"
        aria-pressed={saved}
        disabled={a.busy}
        onClick={() => a.send("save", { id, on: !saved }, "")}
      >
        <Bookmark fill={saved ? "currentColor" : "none"} />
        <span className="post-label">{ar ? (saved ? "محفوظ" : "حفظ") : (saved ? "Saved" : "Save")}</span>
      </Button>
      {a.note}
    </span>
  );
}
export function Block({ id }: { id: number }) {
  const blocked = !!useHub().data?.blocked?.some((b) => b.id === id),
    a = useAction();
  return (
    <span>
      <Button
        disabled={a.busy}
        variant="outline"
        size="sm"
        onClick={() => {
          if (
            blocked ||
            confirm(
              "إيقاف المحادثة الخاصة بينكما؟ ستبقى المشاركات العامة ظاهرة.",
            )
          )
            void a.send("block", { id, on: !blocked });
        }}
      >
        <ShieldBan />
        {blocked ? "إلغاء الحظر" : "حظر المراسلة"}
      </Button>
      {a.note}
    </span>
  );
}
export function Report({ kind, target }: { kind: Kind; target: number }) {
  const ar = useTranslation().lang === "ar";
  const [open, show] = useState(false),
    [reason, edit] = useState(""),
    a = useAction(),
    del = kind === "deletion";
  return (
    <>
      <button
        type="button"
        className="inline-flex items-center gap-1 p-2 text-xs hover:underline"
        onClick={() => show(true)}
      >
        <Flag size={14} />
        <span className="post-label">{ar ? (del ? "طلب حذف الحساب" : "إبلاغ") : (del ? "Request account deletion" : "Report")}</span>
      </button>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!a.busy) show(v);
        }}
      >
        <DialogContent className="max-w-md" dir="rtl">
          <DialogTitle>
            {del ? "طلب حذف حسابي وبياناتي" : "إبلاغ المشرف الرئيسي"}
          </DialogTitle>
          <p className="text-sm">
            {del
              ? "سيُراجع المشرف طلبك ويتحقق من ملكية الحساب قبل الحذف. يمكنك سحب الطلب من مركز العضو."
              : "اشرح المخالفة في ٨ أحرف على الأقل. لا ترسل بيانات حساسة أو محادثات خاصة."}
          </p>
          {!del && (
            <textarea
              className="border rounded-xl p-3 bg-background"
              aria-label="سبب البلاغ"
              rows={4}
              maxLength={800}
              value={reason}
              onChange={(e) => edit(e.target.value)}
            />
          )}
          <Button
            disabled={a.busy || (!del && reason.trim().length < 8)}
            onClick={async () => {
              if (
                await a.send(
                  "case",
                  {
                    kind,
                    target,
                    reason: del ? "طلب حذف الحساب والبيانات" : reason,
                  },
                  "وصل الطلب للمراجعة",
                )
              ) {
                show(false);
                edit("");
              }
            }}
          >
            {del ? "تأكيد طلب المراجعة" : "إرسال البلاغ"}
          </Button>
          {open && a.note}
        </DialogContent>
      </Dialog>
      {!open && a.note}
    </>
  );
}
function SavedCard({ id }: { id: number }) {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ["savedCard", user?.id, id],
    gcTime: 0,
    queryFn: () =>
      customFetch<React.ComponentProps<typeof PostCard>["post"]>(
        "/api/posts/" + id,
      ),
  });
  return q.data ? (
    <PostCard post={q.data} />
  ) : (
    <p>{q.isError ? "تعذر عرض الفائدة" : "…"}</p>
  );
}
export function HubPage() {
  useRequireAuth();
  const { user } = useAuth(),
    q = useHub(),
    a = useAction(),
    [limit, more] = useState(5),
    [, params] = useRoute("/benefit/:id");
  const data = q.data;
  const search = useTerm();
  const ar = useTranslation().lang === "ar";
  const saved = useQuery({
    queryKey:["/api/posts", user?.id, "saved", search.term, data?.saved],
    enabled: !!user && !params && !!search.term,
    gcTime: 0,
    queryFn:({signal})=>customFetch<React.ComponentProps<typeof PostCard>["post"][]>(
      "/api/posts?saved=1&q="+encodeURIComponent(search.term),{signal}),
  });
  if (!user) return null;
  return (
    <AppLayout>
      <main className="max-w-2xl mx-auto p-5 space-y-6">
        {params ? (
          <>
            <Link href="/hub">العودة لمركز العضو</Link>
            <SavedCard id={Number(params.id)} />
          </>
        ) : !data ? (
          <button onClick={() => q.refetch()}>
            {q.isError ? "إعادة المحاولة" : "…"}
          </button>
        ) : (
          <>
            <div className="flex items-center justify-between flex-wrap gap-3">
              <h1 className="text-2xl font-semibold">مركز العضو</h1>
              <a href="#saved" className="text-primary underline">
                المحفوظات ({data.saved.length})
              </a>
            </div>
            <section className="border rounded-2xl p-4 space-y-3 bg-card">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">التنبيهات</h2>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={a.busy}
                  onClick={() => a.send("seen", { stamp: data.stamp }, "")}
                >
                  تحديد كمقروء
                </Button>
              </div>
              {!data.alerts.length && <p>لا تنبيهات حتى الآن</p>}
              {data.alerts.map((n, i) => (
                <Link
                  className="block border-t py-3 break-words"
                  key={i}
                  href={
                    n.kind==="group"?"/halaqah/"+n.target:n.kind === "dm"
                      ? "/messages/" + n.target
                      : n.kind === "meeting"
                        ? "/sessions/" + n.target
                        : "/benefit/" + n.target
                  }
                >
                  {(!data.seen || n.at > data.seen) && (
                    <span className="text-primary font-bold">جديد · </span>
                  )}
                  {n.kind==="group"?"رسائل في ":n.kind === "dm"
                    ? "رسالة من "
                    : n.kind === "meeting"
                      ? "مجلس قريب · "
                      : "تعليق على فائدتك من "}
                  {n.name}
                </Link>
              ))}
            </section>
            <section id="saved" className="space-y-3">
              <h2 className="text-xl font-bold">الفوائد المحفوظة</h2>
              <SectionSearch kind="saved" search={search}/>
              {search.term ? saved.isError ? <Button onClick={()=>saved.refetch()}>{ar?"إعادة المحاولة":"Retry"}</Button>
                : !saved.data ? "…" : !saved.data.length ? <p>{ar?"لا توجد نتائج مطابقة":"No matching results"}</p>
                : saved.data.filter(x=>data.saved.includes(x.id)).map(x=><PostCard key={x.id} post={x}/>) : <>
              {!data.saved.length && (
                <p>اختر «حفظ» تحت أي فائدة لتعود إليها هنا.</p>
              )}
              {data.saved.slice(0, limit).map((id) => (
                <SavedCard id={id} key={id} />
              ))}
              {data.saved.length > limit && (
                <Button onClick={() => more(limit + 5)}>المزيد</Button>
              )}
              </>}
            </section>
            <section className="rounded-2xl border p-4 space-y-3">
              <h2 className="font-bold">الخصوصية والحساب</h2>
              {data.blocked.map((b) => (
                <div key={b.id} className="flex items-center justify-between">
                  {b.name}
                  <Block id={b.id} />
                </div>
              ))}
              {data.deletion ? (
                <div>
                  طلب حذفك قيد المراجعة{" "}
                  <Button
                    variant="outline"
                    disabled={a.busy}
                    onClick={() => a.send("cancel", {})}
                  >
                    سحب الطلب
                  </Button>
                </div>
              ) : (
                <Report kind="deletion" target={user.id} />
              )}
            </section>
            {a.note}
          </>
        )}
      </main>
    </AppLayout>
  );
}
// نهاية مركز العضو
// بداية الإشراف. لا يُفهم منح الشارة على أنه منح صلاحيات إدارة.
export function BadgePicker({ id }: { id: number }) {
  const a = useAction(),
    q = useHub();
  return (
    <span>
      <select
        className="border rounded-md bg-background p-1 text-xs"
        aria-label="شارة الحساب"
        disabled={a.busy || !q.data}
        value={q.data?.badges?.[id] ?? ""}
        onChange={(e) => {
          if (confirm("تعديل شارة الحساب بعد التحقق من صاحبه؟"))
            void a.send(
              "admin/badge",
              { id, badge: e.target.value || null },
              "",
            );
        }}
      >
        <option value="">بدون شارة</option>
        <option value="official">رسمي</option>
        <option value="scholar">شيخ موثّق</option>
      </select>
      {a.note}
    </span>
  );
}
type Ticket = {
  id: number;
  kind: Kind;
  target: number;
  author: number | null;
  reporter: string;
  hidden: boolean;
  summary: string | null;
  reason: string;
  decision: string | null;
};
export function Review() {
  const [offset, page] = useState(0);
  const { user } = useAuth(),
    a = useAction(),
    f = useFlags(),
    q = useQuery({
      queryKey: ["cases", user?.id, offset],
      gcTime: 0,
      queryFn: () =>
        customFetch<{ cases: Ticket[]; stats: Record<string, number> }>(
          "/api/hub/admin?offset=" + offset,
          { cache: "no-store" },
        ),
    });
  return (
    <div className="space-y-5" dir="rtl">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {Object.entries({
          members: "الأعضاء",
          visits: "فتح المنصة اليوم",
          active: "أعضاء نشطون اليوم",
          comments: "تعليقات اليوم",
        }).map(([k, name]) => (
          <div className="bg-muted rounded-xl p-4" key={k}>
            <p className="text-sm">{name}</p>
            <strong className="text-2xl">{q.data?.stats?.[k] ?? "…"}</strong>
          </div>
        ))}
      </div>
      <p className="text-xs">
        اليوم بتوقيت قاعدة البيانات. مرات الفتح تشمل إعادة تحميل الصفحة.
      </p>
      <section className="rounded-2xl border space-y-3 p-4">
        <h2 className="font-bold">إتاحة المنصة</h2>
        {f.data &&
          (["closed", "maintenance"] as const).map((k) => (
            <div
              key={k}
              className="flex flex-wrap justify-between gap-2 items-center"
            >
              <span>
                {k === "closed" ? "تسجيل أعضاء جدد" : "خدمات الأعضاء"} ·{" "}
                {f.data?.[k] ? "متوقفة" : "متاحة"}
              </span>
              <Button
                variant="outline"
                disabled={a.busy}
                onClick={async () => {
                  const next = { ...f.data!, [k]: !f.data![k] };
                  if (
                    next[k] &&
                    !confirm(
                      k === "closed"
                        ? "إيقاف التسجيل الجديد؟"
                        : "إيقاف خدمات الأعضاء للصيانة؟ سيبقى دخول المشرف الرئيسي متاحًا.",
                    )
                  )
                    return;
                  await a.send("availability", next);
                }}
              >
                {f.data?.[k]
                  ? "إعادة الفتح"
                  : k === "closed"
                    ? "إيقاف التسجيل"
                    : "بدء الصيانة"}
              </Button>
            </div>
          ))}
      </section>
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-bold">البلاغات وطلبات الحذف</h2>
        <Button
          variant="outline"
          onClick={() => {
            void q.refetch();
            void f.refetch();
          }}
        >
          تحديث
        </Button>
      </div>
      {a.note}
      {q.isError && <p>تعذّر تحميل البلاغات.</p>}
      {offset > 0 && <Button onClick={() => page(offset - 50)}>السابق</Button>}
      {q.data?.cases.length === 50 && (
        <Button onClick={() => page(offset + 50)}>التالي</Button>
      )}
      {q.data?.cases.length === 0 && <p>لا توجد طلبات معلقة.</p>}
      {q.data?.cases.map((c) => (
        <article
          key={c.id}
          className="p-4 border rounded-2xl space-y-3 break-words bg-card"
        >
          <strong>
            {
              {
                deletion: "حذف حساب",
                post: "بلاغ عن منشور",
                comment: "بلاغ عن تعليق",
                user: "بلاغ عن عضو",
              }[c.kind]
            }{" "}
            #{c.target} ·{" "}
            {c.hidden ? "تعليق مخفي" : c.decision ? "قيد المراجعة" : "جديد"}
          </strong>
          <p>
            مقدّم الطلب <bdi>@{c.reporter}</bdi>
          </p>
          <p className="rounded-lg p-3 bg-muted">{c.reason}</p>
          {c.kind === "comment" && c.author && (
            <Button
              disabled={a.busy}
              variant="outline"
              onClick={() =>
                a.send("admin/comment", { id: c.id, hidden: !c.hidden })
              }
            >
              {c.hidden ? "إعادة إظهار التعليق" : "إخفاء التعليق"}
            </Button>
          )}
          <p>{c.summary ?? "المحتوى غير متاح"}</p>
          {c.author && (
            <Link href={"/profile/" + c.author} className="underline">
              ملف العضو #{c.author}
            </Link>
          )}
          {c.kind === "post" && c.author && (
            <Link className="mx-3 underline" href={"/benefit/" + c.target}>
              مراجعة المنشور
            </Link>
          )}
          <p className="text-xs">
            {c.kind === "deletion"
              ? "تحقق من ملكية الحساب قبل التنفيذ اليدوي. المراجعة لا تحذف أي بيانات."
              : "يمكن تعليق العضوية من تبويب الأعضاء. إغلاق البلاغ لا يعاقب العضو تلقائيًا."}
          </p>
          <div className="flex flex-wrap gap-2">
            {(!c.decision || c.decision === "review") &&
              (["review", "dismiss", "resolve"] as const).map((k) =>
                (k === "review" && c.decision) ||
                (k === "resolve" && c.kind === "deletion") ? null : (
                  <Button
                    key={k}
                    variant="outline"
                    disabled={a.busy}
                    onClick={() => {
                      if (k === "review" || confirm("تأكيد إغلاق الطلب؟"))
                        void a.send("admin/review", { id: c.id, decision: k });
                    }}
                  >
                    {
                      {
                        review: "بدء المراجعة",
                        dismiss: "رفض",
                        resolve: "تمت المعالجة",
                      }[k]
                    }
                  </Button>
                ),
              )}
          </div>
        </article>
      ))}
    </div>
  );
}
// نهاية الإشراف

// بداية إشعار الإصدار لأصحاب النسخ القديمة
function UpdateNotice({path}:{path:string}){
 const version=Number(navigator.userAgent.match(/TollabMobile\/(\d+)/)?.[1])
 const [hidden,hide]=useState(()=>{try{return Number(localStorage.getItem("next-update-6"))>Date.now()}catch{return false}})
 if(!version||version>=6||hidden||path==="/download")return null
 return <aside dir="rtl" role="status" className="fixed top-3 inset-x-3 max-w-md mx-auto rounded-2xl shadow-xl text-primary-foreground bg-primary z-[60] p-4">
 <strong>تحديث جديد · 1.5.0</strong>
 <p className="my-2 text-sm">حدّث التطبيق واسمح بالإشعارات لتصلك تنبيهات الرسائل والحلقات.</p>
 <div className="flex gap-5 items-center"><a className="bg-card text-primary rounded-xl px-4 py-2 font-bold" href="/Tollab.apk?v=6" download>تنزيل التحديث</a>
 <button onClick={()=>{hide(true);try{localStorage.setItem("next-update-6",String(Date.now()+86400000))}catch{}}}>ذكّرني غدًا</button></div></aside>
}
