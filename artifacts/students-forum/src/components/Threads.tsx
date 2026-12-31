import {SectionSearch, useTerm, matches} from "@/components/SectionSearch";
import {SharedText} from "./SocialTools";
import { useState, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { FiArrowRight as ArrowRight, FiBookmark, FiSearch as Search, FiSend as Send, FiUsers as Users } from "react-icons/fi";
import { useRequireAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { Block, Report, HubLink } from "./Hub";
import { Attach, Media, type FileInfo } from "./SocialTools";
import { InitialsAvatar } from "./InitialsAvatar";
type Person = { avatarUrl?:string|null;id: number; displayName: string; username: string };
type Group = {
  id: number;
  name: string;
  gender: string;
  pinned?: boolean;
  lastMessageAt?: string | null;
  description?: string | null;
};
type Entry = {
  id: number;
  userId: number;
  author?: Person;
  content: string;
  createdAt: string;
  assetId?: string;
  mime?: string;
  audioUrl?: string;
};
type Page = { messages: Entry[]; peer?: Person; group?: Group; more?: boolean };
const read = <T,>(path: string, signal?: AbortSignal) =>
  customFetch<T>(path, { signal, cache: "no-store" });
const post = (path: string, body: unknown) =>
  customFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const title = (g: Group, ar: boolean) =>
  ar && /^(Brothers|Sisters).*Halaqah.*General$/i.test(g.name)
    ? g.gender === "male"
      ? "حلقة الإخوة العامة"
      : "حلقة الأخوات العامة"
    : g.name;
// بداية صندوق المحادثات الموحّد
export function Mailbox({
  groups,
  loading,
  failed,
}: {
  groups: Group[];
  loading: boolean;
  failed: boolean;
}) {
  const me = useRequireAuth(),
    ar = useTranslation().lang === "ar",
    qc = useQueryClient();
  const [q, search] = useState(""),
    [tab, pick] = useState(0),
    [busy, set] = useState(false),
    [error, note] = useState("");
  const inbox = useQuery({
    queryKey: ["inbox", me?.id],
    enabled: !!me,
    queryFn: ({ signal }) => read<Person[]>("/api/direct", signal),
    refetchInterval: 16000,
  });
  async function pin(g: Group) {
    set(true);
    note("");
    try {
      await post("/api/chat/groups/" + g.id + "/pin", { pin: !g.pinned });
      await qc.invalidateQueries({ queryKey: ["/api/chat/groups"] });
    } catch {
      note("تعذّر تحديث التثبيت");
    } finally {
      set(false);
    }
  }
  const people = (tab === 2 ? [] : (inbox.data ?? [])).map((p) => ({
    name: p.displayName,photo:p.avatarUrl,
    info: "@" + p.username,
    url: "/messages/" + p.id,
    g: undefined,
  }));
  const rooms = (tab === 1 ? [] : groups).map((g) => ({
    name: title(g, ar),photo:null,
    info:
      (ar ? "حلقة" : "Group") +
      (g.lastMessageAt
        ? " · " + new Date(g.lastMessageAt).toLocaleDateString(ar ? "ar" : "en")
        : ""),
    url: "/halaqah/" + g.id,
    g,
  }));
  const rows = [...people, ...rooms]
    .filter((r) =>
      (r.name + " " + r.info).toLowerCase().includes(q.trim().toLowerCase()),
    )
    .sort((a, b) => Number(!!b.g?.pinned) - Number(!!a.g?.pinned));
  return (
    <>
      <label className="flex items-center gap-3 bg-muted rounded-2xl p-3">
        <Search size={18} />
        <input
          className="w-full bg-transparent outline-none"
          type="search"
          placeholder={ar ? "ابحث في الرسائل والحلقات" : "Search inbox"}
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="flex gap-2">
        {(ar ? ["الكل", "الخاص", "الحلقات"] : ["All", "Direct", "Groups"]).map(
          (v, i) => (
            <button
              className={
                "px-5 py-2 rounded-full text-sm " +
                (tab === i ? "bg-primary text-primary-foreground" : "bg-muted")
              }
              key={v}
              aria-pressed={tab === i}
              onClick={() => pick(i)}
            >
              {v}
            </button>
          ),
        )}
      </div>
      {(error || failed || inbox.isError) && (
        <p role="alert">{error || "تعذّر تحديث بعض المحادثات"}</p>
      )}
      <section className="divide-y rounded-3xl border bg-card overflow-hidden">
        {rows.map(({ url, g, name, info,photo }) => (
          <div key={url} className="flex items-center hover:bg-muted/50">
            <Link
              href={url}
              className="flex items-center flex-1 gap-3 p-4 min-w-0"
            >
              {g ? (
                <span className="shrink-0 rounded-full w-12 h-12 grid place-items-center bg-primary/10 text-primary">
                  <Users />
                </span>
              ) : (
                <InitialsAvatar src={photo} name={name} size="md" />
              )}
              <div className="min-w-0">
                <h3 className="truncate font-semibold">{name}</h3>
                <bdi className="text-sm text-muted-foreground">{info}</bdi>
              </div>
            </Link>
            {g && me?.gender === g.gender && (
              <button
                disabled={busy}
                onClick={() => pin(g)}
                className="tool-dot me-3"
                aria-label={g.pinned ? "إلغاء التثبيت" : "تثبيت الحلقة"}
              >
                <FiBookmark size={20} fill={g.pinned ? "currentColor" : "none"} />
              </button>
            )}
          </div>
        ))}
        {!rows.length && (
          <p className="p-8 text-center">
            {loading || inbox.isLoading
              ? "…"
              : ar
                ? "لا توجد محادثات هنا"
                : "No conversations"}
          </p>
        )}
      </section>
    </>
  );
}
export function Room() {
  const [path] = useLocation();
  return (
    <Thread
      key={path}
      group={path.startsWith("/halaqah/")}
      id={Number(path.split("/")[2])}
    />
  );
}
function Thread({ group, id }: { group: boolean; id: number }) {
  const me = useRequireAuth(),
    ar = useTranslation().lang === "ar",
    qc = useQueryClient();
  const find = useTerm();
  const [finding, toggleFind] = useState(false);
  const root = group ? "/api/chat/groups/" + id : "/api/direct/" + id,
    path = group ? root + "/messages" : root;
  const [text, write] = useState(""),
    [media, attach] = useState<FileInfo | null>(null),
    [busy, wait] = useState(false),
    [sending, send] = useState(false),
    [error, note] = useState(""),
    [serial, bump] = useState(0),
    [before, older] = useState<number>();
  const pane = useRef<HTMLDivElement>(null),
    follow = useRef(true);
  const q = useQuery<Page>({
    queryKey: ["discussion", me?.id, path, before],
    enabled: !!me,
    retry: false,
    refetchInterval: before ? false : 5000,
    queryFn: async ({ signal }) => {
      if (!group)
        return read<Page>(path + (before ? "?before=" + before : ""), signal);
      const [room, messages] = await Promise.all([
        read<Group>(root, signal),
        read<Entry[]>(path, signal),
      ]);
      return { group: room, messages };
    },
  });
  const data = q.isError ? undefined : q.data,
    rows = data?.messages ?? [],
    peer = data?.peer,
    g = data?.group;
  useEffect(() => {
    if (pane.current && follow.current)
      pane.current.scrollTop = pane.current.scrollHeight;
  }, [rows[rows.length - 1]?.id]);
  useEffect(() => {
    if (!pane.current || typeof ResizeObserver === "undefined") return;
    const el = pane.current;
    const o = new ResizeObserver(() => {
      if (follow.current) el.scrollTop = el.scrollHeight;
    });
    o.observe(el.firstElementChild!);
    return () => o.disconnect();
  }, []);
  const disabled = busy || sending || (!media && !text.trim());
  async function submit() {
    if (disabled) return;
    send(true);
    note("");
    try {
      await post(path, {
        content:
          text.trim() ||
          (media?.kind === "image"
            ? "صورة"
            : media?.kind === "video"
              ? "فيديو"
              : "رسالة صوتية"),
        assetId: media?.id,
      });
      write("");
      attach(null);
      bump((x) => x + 1);
      follow.current = true;
      await q.refetch();
      void qc.invalidateQueries({ queryKey: ["inbox"] });
    } catch {
      note("تعذّر الإرسال، تحقق من الاتصال وصلاحية المحادثة.");
    } finally {
      send(false);
    }
  }
  return (
    <main className="thread">
      <header className="bg-card p-3 border-b flex gap-3 items-center">
        <Link href="/messages" aria-label="الرسائل" className="tool-dot">
          <ArrowRight className="ltr:rotate-180" />
        </Link>
        {peer && <InitialsAvatar src={peer.avatarUrl} name={peer.displayName} size="md" />}
        {g && <Users />}
        <div className="flex-1 min-w-0">
          <h1 className="font-semibold truncate">
            {peer?.displayName || (g ? title(g, ar) : "…")}
          </h1>
          {peer ? (
            <Link href={"/profile/" + peer.id}>
              <bdi className="text-xs">@{peer.username}</bdi>
            </Link>
          ) : (
            g && (
              <small>
                {ar ? (g.gender === "male" ? "للإخوة" : "للأخوات") : "Group"}
              </small>
            )
          )}
        </div>
        <button type="button" aria-label={ar?"بحث":"Search"} aria-expanded={finding}
          className="tool-dot" onClick={()=>{toggleFind(!finding);find.set("")}}><Search/></button>
        <HubLink />
      </header>
      {finding && <div className="px-3 pt-2"><SectionSearch kind="messages" search={find}/></div>}
      {peer && (
        <div className="flex items-center justify-end gap-3 px-4 text-xs">
          <Block id={peer.id} />
          <Report kind="user" target={peer.id} />
        </div>
      )}
      <div
        ref={pane}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 90;
        }}
        className="overflow-auto min-h-0 flex-1"
      >
        <div className="p-4 space-y-3">
          {g?.description && title(g, ar) === g.name && (
            <details>
              <summary>عن الحلقة</summary>
              <p dir="auto">{g.description}</p>
            </details>
          )}
          {q.isError ? (
            <button onClick={() => q.refetch()}>
              تعذر فتح المحادثة. إعادة المحاولة
            </button>
          ) : !data ? (
            "…"
          ) : !rows.length ? (
            <p className="text-center py-10 text-muted-foreground">
              ابدأ المحادثة بتحية
            </p>
          ) : null}
          {data?.more && (
            <button onClick={() => older(rows[0]?.id)}>رسائل أقدم</button>
          )}
          {!!find.value.trim() && !!rows.length && !rows.some(m=>matches(find.value,m.content,m.author?.displayName)) &&
            <p>{ar?"لا توجد نتائج في هذه الصفحة":"No matches on this page"}</p>}
          {rows.filter(m=>matches(find.value,m.content,m.author?.displayName)).map((m) => (
            <article
              key={m.id}
              className={"bubble " + (m.userId === me?.id ? "mine" : "")}
            >
              {group && m.author && (
                <Link
                  className="block font-bold text-xs mb-1"
                  href={"/profile/" + m.userId}
                >
                  {m.author.displayName}
                </Link>
              )}
              {m.assetId && m.mime ? (
                <Media
                  src={"/api/room-media/" + m.assetId}
                  kind={m.mime.split("/")[0]!}
                />
              ) : (
                m.audioUrl && <Media src={m.audioUrl} kind="audio" />
              )}
              <p dir="auto" className="whitespace-pre-wrap">
                <SharedText text={m.content}/>
              </p>
              <time className="block opacity-80 text-[11px] text-end">
                {new Date(m.createdAt).toLocaleString(ar ? "ar" : "en", {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            </article>
          ))}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {before ? (
        <button
          className="p-4"
          onClick={() => {
            follow.current = true;
            older(undefined);
          }}
        >
          أحدث الرسائل
        </button>
      ) : data && (peer || g?.gender === me?.gender) ? (
        <form
          className="thread-input"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Attach
            key={serial}
            room
            onBusy={wait}
            onChange={attach}
            disabled={sending}
          />
          <input
            className="flex-1 min-w-24 rounded-full bg-muted px-4 py-3"
            value={text}
            disabled={sending}
            onChange={(e) => write(e.target.value)}
            maxLength={1000}
            placeholder={ar ? "اكتب رسالة…" : "Message…"}
          />
          <button
            aria-label="إرسال"
            disabled={disabled}
            className="bg-primary text-primary-foreground rounded-lg p-3 disabled:opacity-50"
          >
            <Send size={18} />
          </button>
        </form>
      ) : g ? (
        <p>للقراءة فقط</p>
      ) : null}
    </main>
  );
}
// نهاية المحادثات
