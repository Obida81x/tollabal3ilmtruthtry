import {SharedText} from "./SocialTools";
import { useEffect, useState, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { InitialsAvatar } from "./InitialsAvatar";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { Attach, Share, type FileInfo } from "./SocialTools";
import { FiPlus as Plus, FiEye as Eye, FiChevronLeft as ChevronLeft, FiChevronRight as ChevronRight, FiPause as Pause, FiPlay as Play } from "react-icons/fi";
import { Button } from "./ui/button";
type Story = {
  id: number;
  content: string;
  createdAt: string;
  expiresAt: string;
  audioUrl?: string;
  imageUrl?: string;
  videoUrl?: string;
};
type Row = { user: { avatarUrl?:string|null;id: number; displayName: string }; stories: Story[] };
// بداية شريط القصص
export function StoryTray() {
  const { user } = useAuth(),
    ar = useTranslation().lang === "ar";
  const q = useQuery({
    queryKey: ["stories", user?.id],
    queryFn: () => customFetch<Row[]>("/api/stories"),
    refetchInterval: 60000,
  });
  const [id, open] = useState<number>(),
    [adding, add] = useState(false),
    [text, set] = useState(""),
    [file, attach] = useState<FileInfo | null>(null),
    [busy, wait] = useState(false),
    [pending, save] = useState(false),
    [err, note] = useState("");
  const list = (q.data ?? []).flatMap((r) =>
    [...r.stories]
      .reverse()
      .filter((s) => Date.parse(s.expiresAt) > Date.now())
      .map((s) => ({ ...s, user: r.user })),
  );
  const i = list.findIndex((s) => s.id === id),
    s = list[i],
    mine = !!s && user?.id === s.user.id;
  const [paused, stop] = useState(false),
    [show, view] = useState(false);
  const media = useRef<HTMLMediaElement | null>(null);
  function jump(next?: number) {
    open(next);
    stop(false);
    view(false);
  }
  useEffect(() => {
    const target = Number(new URLSearchParams(location.search).get("story"));
    if (target) jump(target);
  }, []);
  useEffect(() => {
    if (s && user && !mine)
      void customFetch("/api/stories/" + s.id + "/views", {
        method: "POST",
      }).catch(() => {});
  }, [s?.id, user?.id]);
  const people = useQuery({
    queryKey: ["views", id, user?.id],
    enabled: mine && show,
    queryFn: () =>
      customFetch<{ id: number; name: string; username: string }[]>(
        "/api/stories/" + id + "/views",
      ),
  });
  function advance() {
    jump(list[i + 1]?.id);
  }
  async function publish() {
    save(true);
    note("");
    try {
      await customFetch("/api/stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content:
            text.trim() ||
            (file?.kind === "audio"
              ? "قصة صوتية"
              : file?.kind === "image"
                ? "صورة"
                : "فيديو"),
          ...(file ? { [file.kind + "Url"]: file.url } : {}),
        }),
      });
      add(false);
      set("");
      attach(null);
      void q.refetch();
    } catch {
      note("تعذّر نشر القصة، حاول مجددًا");
    } finally {
      save(false);
    }
  }
  return (
    <>
      <section className="flex gap-3 overflow-x-auto py-2">
        <button className="story-item" onClick={() => add(true)}>
          <span className="story-ring new-ring">
            <Plus />
          </span>
          {ar ? "أضف قصة" : "New story"}
        </button>
        {q.data?.map(({ user: u }) => {
          const first = list.find((x) => x.user.id === u.id);
          return (
            first && (
              <button
                key={u.id}
                className="story-item"
                data-testid={"button-story-" + u.id}
                onClick={() => jump(first.id)}
              >
                <span className="story-ring">
                  <InitialsAvatar src={u.avatarUrl} name={u.displayName} size="lg" />
                </span>
                <span className="truncate block max-w-full">
                  {u.displayName}
                </span>
              </button>
            )
          );
        })}
        {q.isError && <button onClick={() => q.refetch()}>تحديث القصص</button>}
      </section>
      {id && !s && q.isSuccess ? (
        <button onClick={() => jump()}>القصة منتهية أو غير متاحة ×</button>
      ) : null}
      <Dialog
        open={adding}
        onOpenChange={(v) => {
          if (!pending) {
            add(v);
            attach(null);
            wait(false);
            note("");
          }
        }}
      >
        <DialogContent className="max-w-md max-h-[90dvh] overflow-y-auto">
          <DialogTitle>
            {ar ? "قصتك لمدة ٢٤ ساعة" : "Your story for 24 hours"}
          </DialogTitle>
          <textarea
            className="rounded-xl bg-muted p-4 w-full"
            maxLength={500}
            rows={4}
            value={text}
            disabled={pending}
            onChange={(e) => set(e.target.value)}
            placeholder={ar ? "ماذا تودّ أن تشارك؟" : "Share a story"}
          />
          <Attach onBusy={wait} onChange={attach} disabled={pending} />
          {err && <p role="alert">{err}</p>}
          <Button
            disabled={busy || pending || (!text.trim() && !file)}
            onClick={publish}
          >
            {pending ? "…" : ar ? "نشر القصة" : "Publish"}
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!s}
        onOpenChange={(v) => {
          if (!v) jump();
        }}
      >
        {s && (
          <DialogContent className="story-stage" dir="rtl">
            <div className="flex gap-1 pe-9">
              {list
                .filter((x) => x.user.id === s.user.id)
                .map((x) => (
                  <div
                    key={x.id}
                    className="flex-1 bg-white/30 h-1 rounded-full"
                  >
                    <div
                      className="bg-white h-full"
                      style={{
                        width: list.indexOf(x) <= i ? "100%" : "0%",
                        animation:
                          x === s && !s.videoUrl && !s.audioUrl
                            ? "storyFill 10s linear forwards"
                            : undefined,
                        animationPlayState:
                          paused || show ? "paused" : "running",
                      }}
                      onAnimationEnd={() => {
                        if (x === s) advance();
                      }}
                    />
                  </div>
                ))}
            </div>
            <div className="flex gap-3 items-center">
              <InitialsAvatar src={s.user.avatarUrl} name={s.user.displayName} size="md" />
              <DialogTitle className="text-base flex-1 truncate">
                {s.user.displayName}
              </DialogTitle>
              {!s.videoUrl && !s.audioUrl && (
                <button
                  aria-label="تشغيل أو إيقاف"
                  onClick={() => stop(!paused)}
                >
                  {paused ? <Play /> : <Pause />}
                </button>
              )}
              <Share onOpen={()=>{stop(true);media.current?.pause()}} path={"/home?story=" + id} />
            </div>
            <div
              key={id}
              className="flex-1 min-h-0 overflow-auto flex flex-col items-center gap-4 py-4"
            >
              <div className="my-auto w-full space-y-4">
                {s.imageUrl && (
                  <img
                    src={s.imageUrl}
                    className="object-contain mx-auto max-h-[53dvh]"
                    alt="صورة القصة"
                  />
                )}
                {s.videoUrl && (
                  <video
                    controls
                    autoPlay
                    playsInline
                    ref={(e) => {
                      media.current = e;
                    }}
                    onEnded={advance}
                    className="w-full max-h-[53dvh]"
                    src={s.videoUrl}
                  />
                )}
                {s.audioUrl && (
                  <audio
                    controls
                    ref={(e) => {
                      media.current = e;
                    }}
                    onEnded={advance}
                    className="w-full"
                    src={s.audioUrl}
                  />
                )}
                <p
                  className="text-center leading-loose text-xl whitespace-pre-wrap [overflow-wrap:anywhere]"
                  dir="auto"
                >
                  <SharedText text={s.content}/>
                </p>
              </div>
            </div>
            {show && mine && (
              <div className="max-h-44 overflow-auto bg-black/30 p-4 rounded-xl">
                {people.isError
                  ? "تعذر التحميل"
                  : people.isLoading
                    ? "…"
                    : people.data?.length
                      ? people.data.map((p) => (
                          <p key={p.id}>
                            {p.name} <bdi>@{p.username}</bdi>
                          </p>
                        ))
                      : "لم يشاهدها أحد بعد"}
              </div>
            )}
            <div className="flex items-center justify-between">
              <button
                aria-label="السابق"
                disabled={!i}
                onClick={() => jump(list[i - 1]?.id)}
              >
                <ChevronRight />
              </button>
              {mine ? (
                <button
                  className="inline-flex gap-2"
                  onClick={() => {
                    media.current?.pause();
                    view(!show);
                  }}
                >
                  <Eye /> المشاهدون
                </button>
              ) : (
                <small>يظهر اسمك لصاحب القصة</small>
              )}
              <button aria-label="التالي" onClick={advance}>
                <ChevronLeft />
              </button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
// نهاية شريط القصص
