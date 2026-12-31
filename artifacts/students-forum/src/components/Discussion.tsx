import {SectionSearch, useTerm, matches} from "./SectionSearch";
import {Block,Report} from "./Hub";
import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { Link, useRoute } from "wouter";
import { FiMessageCircle as MessageCircle, FiSend as Send } from "react-icons/fi";
import { AppLayout } from "./AppLayout";
import { Button } from "./ui/button";
import { useTranslation } from "@/lib/i18n";
import { useAuth, useRequireAuth } from "@/lib/auth";

type Person = { id: number; displayName: string; username: string };
type Entry = {
  id: number;
  userId: number;
  createdAt: string;
  content: string;
  author?: Person;
};
type Thread = { messages: Entry[]; peer?: Person; more?: boolean };
// لا نحتفظ بالمراسلات عند مغادرة المحادثة أو تبديل الحساب.
export function Discussion({
  path,
  direct = false,
  like, actions, canComment = true,
}: {
  path: string;
  direct?: boolean;
  like?: React.ReactNode;
  actions?: React.ReactNode;
  canComment?: boolean;
}) {
  const { user } = useAuth(),
    ar = useTranslation().lang === "ar";
  const [open, toggle] = useState(direct),
    [text, set] = useState(""),
    [busy, wait] = useState(false),
    [problem, fail] = useState("");
  const [before, older] = useState<number>();
  const box = useRef<HTMLDivElement>(null);
  const url = before ? path + "?before=" + before : path;
  const q = useQuery<Thread>({
    queryKey: ["discussion", user?.id, url],
    enabled: open && !!user,
    gcTime: 0,
    retry: (count,error) => count<1 && ((error as {status?:number}).status??500)>=500,
    refetchInterval: direct && !before ? 6000 : false,
    queryFn: async ({ signal }) =>
      direct
        ? customFetch<Thread>(url, { signal, cache: "no-store" })
        : {
            messages: await customFetch<Entry[]>(path, {
              signal,
              cache: "no-store",
            }),
          },
  });
  const status = (q.error as {status?:number}|null)?.status;
  const loadError = status===401
    ? (ar?"انتهت الجلسة. سجّل الدخول مجددًا.":"Session expired. Sign in again.")
    : status===403
      ? (ar?"لا تملك صلاحية فتح هذا النقاش.":"Access denied.")
      : !status
        ? (ar?"تعذر الاتصال. تحقق من الإنترنت.":"Check your connection.")
        : direct
          ? (ar?"تعذّر تحميل الرسائل.":"Could not load messages.")
          : (ar?"تعذّر تحميل التعليقات. حاول مجددًا.":"Could not load comments.");
  const search = useTerm();
  const latest = q.data?.messages.at(-1)?.id;
  useEffect(() => {
    if (direct && box.current && !before)
      box.current.scrollTop = box.current.scrollHeight;
  }, [latest, before, direct]);
  const send = async () => {
    if ((!direct && !canComment) || busy || !text.trim()) return;
    wait(true);
    fail("");
    try {
      await customFetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text.trim() }),
      });
      set("");
      await q.refetch();
    } catch {
      fail(
        ar
          ? "تعذّر الإرسال. تحقق من الاتصال وصلاحية المحادثة."
          : "Could not send. Check connection and permissions.",
      );
      await q.refetch();
    } finally {
      wait(false);
    }
  };
  return (
    <section className="mt-3 border-t pt-2">
      <div className="post-tools flex flex-wrap items-center gap-1 text-primary">
        {like}
      {!direct && user && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          <MessageCircle />
          <span className={like ? "sr-only" : undefined}>{ar ? "التعليقات" : "Comments"}</span> {q.data?.messages.length}
        </Button>
      )}
        {actions}
      </div>
      {open &&
        (q.isError ? (
          <div role="alert">
            {loadError} {status && <bdi>({status})</bdi>}{" "}
            <Button variant="outline" onClick={() => q.refetch()}>
              {ar ? "إعادة المحاولة" : "Retry"}
            </Button>
          </div>
        ) : q.isLoading ? (
          <p>…</p>
        ) : (
          <>
            {q.data?.peer && (
              <h2 className="font-bold py-3">
                {q.data.peer.displayName} <bdi>@{q.data.peer.username}</bdi>
              </h2>
            )}
            {direct&&q.data?.peer&&<div className="flex gap-2 flex-wrap"><Block id={q.data.peer.id}/><Report kind="user" target={q.data.peer.id}/></div>}
            {q.data?.more && (
              <Button
                variant="ghost"
                onClick={() => older(q.data?.messages[0]?.id)}
              >
                {ar ? "رسائل أقدم" : "Older messages"}
              </Button>
            )}
            {!direct && !!q.data?.messages.length && <SectionSearch kind="comments" search={search}/>}
            <div ref={box} className="space-y-2 overflow-y-auto max-h-[48dvh]">
              {!q.data?.messages.length && (
                <p className="text-sm text-muted-foreground py-3">
                  {ar
                    ? direct
                      ? "ابدأ المحادثة"
                      : "كن أول من يعلّق"
                    : "Start the discussion"}
                </p>
              )}
              {!!search.value.trim() && !q.data?.messages.some(m=>matches(search.value,m.content,m.author?.displayName)) &&
                <p>{ar?"لا توجد نتائج مطابقة":"No matching results"}</p>}
              {q.data?.messages.filter(m=>matches(search.value,m.content,m.author?.displayName)).map((m) => (
                <article
                  key={m.id}
                  className={
                    "rounded-xl p-3 w-fit max-w-[92%] " +
                    (m.userId === user?.id
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted " + (direct ? "ms-auto" : ""))
                  }
                >
                  {m.author && (
                    <Link
                      className="font-semibold text-sm"
                      href={"/profile/" + m.userId}
                    >
                      {m.author.displayName}
                    </Link>
                  )}
                  <p dir="auto" className="whitespace-pre-wrap break-words">
                    {m.content}
                  </p>
                  {!direct&&m.userId!==user?.id&&<Report kind="comment" target={m.id}/>}
                  <time className="text-xs opacity-80">
                    {new Date(m.createdAt).toLocaleString(ar ? "ar" : "en")}
                  </time>
                </article>
              ))}
            </div>
            {!direct && !canComment ? (
              <p role="note" className="mt-3 text-sm text-muted-foreground">
                {ar ? "التعليق متاح بين أعضاء من الجنس نفسه فقط." : "Only members of the same gender as the author can comment."}
              </p>
            ) : before ? (
              <Button onClick={() => older(undefined)}>
                {ar ? "أحدث الرسائل" : "Latest messages"}
              </Button>
            ) : (
              <form
                className="mt-3 flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void send();
                }}
              >
                <textarea
                  aria-label={ar ? "النص" : "Text"}
                  className="bg-background border p-3 rounded-xl flex-1 min-w-0"
                  rows={2}
                  maxLength={1000}
                  value={text}
                  disabled={busy}
                  onChange={(e) => set(e.target.value)}
                  placeholder={
                    ar
                      ? direct
                        ? "اكتب رسالة خاصة"
                        : "اكتب تعليقًا"
                      : direct
                        ? "Private message"
                        : "Add comment"
                  }
                />
                <Button
                  type="submit"
                  size="icon"
                  aria-label={ar ? "إرسال" : "Send"}
                  disabled={!text.trim() || busy}
                >
                  <Send />
                </Button>
              </form>
            )}
          </>
        ))}
      {problem && <p role="alert">{problem}</p>}
    </section>
  );
}
export function Inbox() {
  const me = useRequireAuth(),
    ar = useTranslation().lang === "ar";
  const [, params] = useRoute("/messages/:id"),
    id = params?.id;
  const q = useQuery({
    queryKey: ["inbox", me?.id],
    enabled: !!me && !id,
    gcTime: 0,
    retry: false,
    refetchInterval: 15000,
    queryFn: ({ signal }) =>
      customFetch<Person[]>("/api/direct", { signal, cache: "no-store" }),
  });
  if (!me) return null;
  return (
    <AppLayout>
      <main className="max-w-2xl mx-auto p-5">
        <h1 className="font-bold text-2xl">
          {ar ? "الرسائل الخاصة" : "Private messages"}
        </h1>
        <p className="text-sm text-muted-foreground my-3">
          {ar
            ? "المراسلة متاحة بين الإخوة فقط أو بين الأخوات فقط."
            : "Private messaging is limited to members of the same gender."}
        </p>
        {id ? (
          <>
            <Link href="/messages" className="underline">
              {ar ? "كل المحادثات" : "All conversations"}
            </Link>
            <Discussion
              key={me.id + ":" + id}
              direct
              path={"/api/direct/" + Number(id)}
            />
          </>
        ) : (
          <>
            <Link href="/members" className="text-primary underline">
              {ar ? "افتح ملف عضو لبدء محادثة" : "Start from a member profile"}
            </Link>
            {q.isError ? (
              <p role="alert">
                {ar ? "تعذر تحميل الرسائل" : "Unable to load messages"}
              </p>
            ) : q.isLoading ? (
              "…"
            ) : !q.data?.length ? (
              <p className="my-4">
                {ar ? "لا توجد محادثات بعد" : "No conversations yet"}
              </p>
            ) : (
              q.data.map((u) => (
                <Link
                  key={u.id}
                  href={"/messages/" + u.id}
                  className="block my-3 p-4 bg-card rounded-xl border"
                >
                  {u.displayName} <bdi>@{u.username}</bdi>
                </Link>
              ))
            )}
          </>
        )}
      </main>
    </AppLayout>
  );
}
// نهاية واجهة المحادثات
