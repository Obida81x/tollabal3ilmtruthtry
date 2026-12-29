import { useEffect, useRef, useState } from "react";
import { useRoute, Link } from "wouter";
import {
  ArrowLeft,
  ArrowRight,
  Send,
  Mic,
  Square,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import {
  useGetChatGroup,
  useListChatMessages,
  usePostChatMessage,
  getGetChatGroupQueryKey,
  getListChatMessagesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useRequireAuth } from "@/lib/auth";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { InitialsAvatar } from "@/components/InitialsAvatar";
import { Skeleton } from "@/components/ui/skeleton";
import { timeAgo } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n";
import { uploadMedia } from "@/lib/upload";

export default function HalaqahRoomPage() {
  const user = useRequireAuth();
  const { t, lang } = useTranslation();
  const [, params] = useRoute<{ id: string }>("/halaqah/:id");
  const groupId = params?.id ? Number(params.id) : 0;
  const queryClient = useQueryClient();

  const { data: group, isError: groupError } = useGetChatGroup(groupId, {
    query: {
      enabled: !!groupId,
      queryKey: getGetChatGroupQueryKey(groupId),
    },
  });
  const {
    data: messages,
    isLoading,
    isError: messagesError,
  } = useListChatMessages(groupId, {
    query: {
      enabled: !!groupId,
      queryKey: getListChatMessagesQueryKey(groupId),
      refetchInterval: 4000,
      retry: 1,
    },
  });
  const post = usePostChatMessage();

  const [content, setContent] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const [retryAudio, retry] = useState<File | null>(null);
  const [opening, prepare] = useState(false);
  const current = useRef(0);
  useEffect(() => {
    current.current++;
    retry(null);
    setRecordError(null);
    setIsRecording(false);
    setUploadingAudio(false);
    prepare(false);
    return () => {
      current.current++;
      const recorder = mediaRecorderRef.current;
      if (recorder) {
        recorder.onstop = null;
        if (recorder.state !== "inactive") recorder.stop();
        recorder.stream.getTracks().forEach((t) => t.stop());
        mediaRecorderRef.current = null;
      }
    };
  }, [groupId]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: getListChatMessagesQueryKey(groupId),
    });

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    post.mutate(
      { id: groupId, data: { content: content.trim() } },
      {
        onSuccess: () => {
          setContent("");
          invalidate();
        },
      },
    );
  };

  // بداية التسجيل. نحفظ المقطع في ذاكرة الصفحة عند تعذّر الرفع.
  const sendVoice = async (file: File) => {
    const epoch = current.current;
    setUploadingAudio(true);
    setRecordError(null);
    let uploaded = false;
    try {
      const result = await uploadMedia(file);
      if(result.kind!=="audio"||!result.url)throw new Error("audio");
      if (current.current !== epoch) return;
      uploaded = true;
      await post.mutateAsync({
        id: groupId,
        data: { content: t("halaqah.voiceMessage"), audioUrl: result.url },
      });
      if (current.current !== epoch) return;
      retry(null);
      void invalidate();
    } catch {
      if (current.current !== epoch) return;
      retry(file);
      setRecordError(
        lang === "ar"
          ? uploaded
            ? "تعذّر تأكيد إرسال التسجيل للحلقة. راجع آخر الرسائل قبل الإعادة."
            : "تعذّر رفع الصوت. احتفظنا بالمقطع هنا لإعادة المحاولة."
          : "Voice note failed. Check recent messages before retrying.",
      );
    } finally {
      if (current.current === epoch) setUploadingAudio(false);
    }
  };
  const handleRecord = async () => {
    const active = mediaRecorderRef.current;
    if (active) {
      if (active.state !== "inactive") active.stop();
      return;
    }
    const epoch = current.current;
    setRecordError(null);
    prepare(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (current.current !== epoch) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
        "audio/webm",
      ].find((m) => MediaRecorder.isTypeSupported(m));
      // بعض نسخ WebView تعلن دعم الترميز ثم ترفض إعداد معدل البت.
      let mr: MediaRecorder;
      try {mr = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 48000,
      }); mr.start() } catch {
        mr=new MediaRecorder(stream);
        mr.start()
      }
      const chunks: Blob[] = [];
      let failed = false,
        limit = false;
      mr.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      mr.onerror = () => {
        failed = true;
        mr.stream.getTracks().forEach((t) => t.stop());
      };
      mr.onstop = () => {
        mr.stream.getTracks().forEach((t) => t.stop());
        if (current.current !== epoch) return;
        mediaRecorderRef.current = null;
        setIsRecording(false);
        const container = (chunks[0]?.type || mr.mimeType || mimeType || "")
          .split(";")[0]!
          .trim().toLowerCase();
        // مصدر المسجل صوت حصراً حتى عندما يسمي النظام الحاوية فيديو.
        const mime=container.replace(/^video\/(webm|mp4)$/,"audio/$1").replace("audio/x-m4a","audio/mp4");
        const ext = (
          {
            "audio/webm": "webm",
            "audio/mp4": "m4a",
            "audio/ogg": "ogg",
          } as Record<string, string>
        )[mime];
        if (failed || !chunks.length || !ext) {
          setRecordError(t("halaqah.recordError"));
          return;
        }
        const file = new File(chunks, "voice-" + Date.now() + "." + ext, {
          type: mime,
        });
        if (limit) {
          retry(file);
          return;
        }
        void sendVoice(file);
      };
      mediaRecorderRef.current = mr;
      setIsRecording(true);
      const timer = window.setTimeout(() => {
        if (mr.state === "recording") {
          limit = true;
          mr.stop();
        }
      }, 180000);
      mr.addEventListener("stop", () => clearTimeout(timer), { once: true });
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (current.current === epoch)
        setRecordError(
          lang === "ar"
            ? "تعذّر التسجيل. من إعدادات الهاتف افتح التطبيقات ثم مجتمع طلبة العلم ثم الأذونات واسمح بالميكروفون."
            : t("halaqah.recordError"),
        );
    } finally {
      if (current.current === epoch) prepare(false);
    }
  };
  // نهاية التسجيل

  const BackIcon = lang === "ar" ? ArrowRight : ArrowLeft;
  // Show error if group or messages couldn't load
  if ((groupError || messagesError) && !isLoading) {
    return (
      <AppLayout>
        <div className="max-w-3xl mx-auto px-4 lg:px-10 py-12 text-center space-y-4">
          <AlertCircle className="h-10 w-10 text-destructive mx-auto" />
          <h2 className="text-lg font-semibold text-foreground">
            Could not load this room
          </h2>
          <p className="text-sm text-muted-foreground">
            This halaqah room may be restricted to your gender group, or there
            was a connection problem.
          </p>
          <div className="flex justify-center gap-3">
            <Button variant="outline" asChild>
              <Link href="/halaqah">
                <BackIcon className="h-4 w-4 mr-1" /> Back to Rooms
              </Link>
            </Button>
            <Button
              onClick={() =>
                queryClient.invalidateQueries({
                  queryKey: getListChatMessagesQueryKey(groupId),
                })
              }
            >
              <RefreshCw className="h-4 w-4 mr-1" /> Try again
            </Button>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="max-w-3xl mx-auto px-4 lg:px-10 py-6 flex flex-col h-[calc(100vh-4rem)] lg:h-[calc(100vh-5rem)]">
        <div className="flex items-center gap-3 mb-4">
          <Link href="/halaqah" data-testid="link-back-halaqah">
            <Button variant="ghost" size="sm" className="gap-1">
              <BackIcon className="h-4 w-4" /> {t("halaqah.allHalaqahs")}
            </Button>
          </Link>
        </div>
        <Card
          className={
            "mb-4 border-l-4 " +
            (user?.gender === "male"
              ? "border-l-blue-500 border-card-border"
              : "border-l-pink-500 border-card-border")
          }
        >
          <CardContent className="p-5">
            <div
              className={
                "inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] uppercase tracking-wide font-medium mb-2 " +
                (user?.gender === "male"
                  ? "bg-blue-500/10 text-blue-700 dark:text-blue-300"
                  : "bg-pink-500/10 text-pink-700 dark:text-pink-300")
              }
              data-testid="badge-room-gender"
            >
              {user?.gender === "male"
                ? t("common.brothers")
                : t("common.sisters")}
            </div>
            <h1
              className="text-2xl text-foreground"
              style={{ fontFamily: "var(--app-font-serif)" }}
              data-testid="text-group-title"
            >
              {group?.name ?? t("halaqah.fallbackName")}
            </h1>
            {group?.description && (
              <p className="text-sm text-muted-foreground mt-1">
                {group.description}
              </p>
            )}
            <p
              className="text-xs text-muted-foreground mt-2"
              data-testid="text-room-gender-banner"
            >
              {user?.gender === "male"
                ? t("halaqah.brothersBanner")
                : t("halaqah.sistersBanner")}
            </p>
          </CardContent>
        </Card>

        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto space-y-3 pr-1 pb-4"
          data-testid="container-messages"
        >
          {isLoading && <Skeleton className="h-20 w-full" />}
          {messages?.map((m) => {
            const mine = m.userId === user?.id;
            const hasAudio = !!(m as { audioUrl?: string | null }).audioUrl;
            const audioUrl = (m as { audioUrl?: string | null }).audioUrl;
            return (
              <div
                key={m.id}
                className={`flex gap-2 ${mine ? "flex-row-reverse" : ""}`}
                data-testid={`message-${m.id}`}
              >
                <InitialsAvatar name={m.author?.displayName ?? "?"} size="sm" />
                <div className={`max-w-[75%] ${mine ? "items-end" : ""}`}>
                  <div
                    className={`flex items-center gap-2 text-xs text-muted-foreground mb-1 ${mine ? "flex-row-reverse" : ""}`}
                  >
                    <span data-testid={`text-author-${m.id}`}>
                      {m.author?.displayName}
                    </span>
                    <span>{timeAgo(m.createdAt, t)}</span>
                  </div>
                  <div
                    className={`px-4 py-2.5 rounded-lg ${
                      mine
                        ? "bg-primary text-primary-foreground rounded-tr-sm"
                        : "bg-card border border-card-border rounded-tl-sm"
                    }`}
                    data-testid={`text-message-${m.id}`}
                  >
                    {hasAudio && audioUrl ? (
                      <div className="space-y-1">
                        <div className="text-xs opacity-70 flex items-center gap-1">
                          <Mic className="h-3 w-3" />{" "}
                          {t("halaqah.voiceMessage")}
                        </div>
                        <audio src={audioUrl} controls className="h-8 w-48" />
                      </div>
                    ) : (
                      m.content
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {!isLoading && messages?.length === 0 && (
            <div className="text-center text-muted-foreground py-12">
              {t("halaqah.noMessages")}
            </div>
          )}
        </div>

        {recordError && (
          <div className="flex items-center gap-2 text-xs text-destructive bg-destructive/10 rounded-md px-3 py-2 mb-2">
            <AlertCircle className="h-3 w-3 shrink-0" />
            {recordError}
          </div>
        )}

        {retryAudio && (
          <div className="flex gap-2">
            <Button
              disabled={uploadingAudio}
              onClick={() => sendVoice(retryAudio)}
            >
              {lang === "ar" ? "إرسال المقطع" : "Retry audio"}
            </Button>
            <Button
              variant="outline"
              disabled={uploadingAudio}
              onClick={() => {
                retry(null);
                setRecordError(null);
              }}
            >
              {lang === "ar" ? "حذف المقطع" : "Discard"}
            </Button>
          </div>
        )}
        {isRecording && (
          <p role="status">
            {lang === "ar"
              ? "جارٍ التسجيل. اضغط المربع للإرسال، الحد الأقصى ٣ دقائق."
              : "Recording. Tap stop to send. Maximum 3 minutes."}
          </p>
        )}
        <form
          onSubmit={handleSend}
          className="flex gap-2 pt-3 border-t border-border"
        >
          <Input
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={t("halaqah.messagePlaceholder")}
            maxLength={1000}
            data-testid="input-message"
            disabled={isRecording || uploadingAudio}
          />
          <Button
            type="button"
            variant={isRecording ? "destructive" : "outline"}
            size="icon"
            onClick={handleRecord}
            disabled={
              opening || !!retryAudio || uploadingAudio || post.isPending
            }
            data-testid="button-voice"
            title={
              isRecording
                ? t("halaqah.stopRecording")
                : t("halaqah.voiceMessage")
            }
          >
            {isRecording ? (
              <Square className="h-4 w-4" />
            ) : uploadingAudio ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </Button>
          <Button
            type="submit"
            disabled={
              !content.trim() || post.isPending || isRecording || uploadingAudio
            }
            data-testid="button-send"
            className="gap-1"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">{t("common.send")}</span>
          </Button>
        </form>
      </div>
    </AppLayout>
  );
}
