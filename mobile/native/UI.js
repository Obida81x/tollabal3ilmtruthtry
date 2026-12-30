import { t, dateText } from "./language";
import React, { useState, useEffect, useContext, useRef } from "react";
import {
  Alert,
  Text,
  Pressable,
  View,
  Image,
  TextInput,
  ActivityIndicator,
  ScrollView,
  Linking,
  Share,
  AppState,
} from "react-native";
import { label as translate } from "./language";
import Icon from "@expo/vector-icons/Feather";
import * as Picker from "expo-image-picker";
import * as Audio from "expo-audio";
import { useVideoPlayer, VideoView } from "expo-video";
import { attachment, mediaSource, site, demo } from "./core";

export const Context = React.createContext(null);
export const useApp = () => useContext(Context);
export const light = {
  bg: "#f7f4e9",
  ink: "#283122",
  card: "#fffef9",
  line: "#e4dfcd",
  accent: "#405530",
  soft: "#e9eedc",
  muted: "#5d644c",
  contrast: "#ffffff",
  gold: "#e2bd75",
  danger: "#9e2643",
  goldInk: "#231d17",
};
export const dark = {
  bg: "#171c15",
  ink: "#f7f4dc",
  card: "#242c20",
  line: "#414c36",
  accent: "#c9da98",
  soft: "#32402d",
  muted: "#c3c9ae",
  contrast: "#17210e",
  gold: "#e9c17d",
  danger: "#ffb4bc",
  goldInk: "#231d17",
};
export function T({ children, title, small, style, ...props }) {
  const { c, english } = useApp();
  return (
    <Text
      {...props}
      style={[
        {
          fontFamily: title ? "CairoBold" : "Cairo",
          color: small ? c.muted : c.ink,
          fontSize: title ? 19 : small ? 13 : 16,
          textAlign: english ? "left" : "right",
          writingDirection: english ? "ltr" : "rtl",
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function Row({ children, style }) {
  const { english } = useApp();
  return (
    <View
      style={[
        {
          flexDirection: english ? "row" : "row-reverse",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 8,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
export function Card({ children, style }) {
  const { c, english } = useApp();
  return (
    <View
      style={[
        {
          padding: 15,
          gap: 10,
          borderWidth: 1,
          borderColor: c.line,
          borderRadius: 18,
          backgroundColor: c.card,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
export function fail(e) {
  Alert.alert(
    t("تعذّر إكمال العملية"),
    t(e?.message || "تحقّق من اتصال الإنترنت"),
  );
}
export function B({
  children,
  icon,
  on,
  solid,
  danger,
  disabled,
  style,
  label,
  raw = false,
  gold = false,
}) {
  const { c, english } = useApp(),
    [busy, set] = useState(false),
    lock = useRef(false);
  const text = raw ? children : translate(english, children);
  const color = gold
    ? c.goldInk
    : danger
      ? c.danger
      : solid
        ? c.contrast
        : c.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={String(
        label ? translate(english, label) : (text ?? icon),
      )}
      accessibilityState={{ disabled: !!disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={async () => {
        if (lock.current) return;
        lock.current = true;
        set(true);
        try {
          await on?.();
        } catch (e) {
          fail(e);
        } finally {
          lock.current = false;
          set(false);
        }
      }}
      style={({ pressed }) => [
        {
          maxWidth: "100%",
          borderRadius: 14,
          backgroundColor: gold ? c.gold : solid ? c.accent : c.soft,
          minHeight: 44,
          paddingHorizontal: 12,
          paddingVertical: 6,
          flexDirection: english ? "row" : "row-reverse",
          alignItems: "center",
          justifyContent: "center",
          gap: 7,
          opacity: pressed || disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : icon ? (
        <Icon name={icon} size={18} color={color} />
      ) : null}
      {children != null && (
        <T
          style={{
            color,
            fontFamily: "CairoBold",
            fontSize: 14,
            flexShrink: 1,
          }}
        >
          {text}
        </T>
      )}
    </Pressable>
  );
}
export function Input({
  value,
  set,
  hint,
  multi,
  secret,
  keyboard = "default",
  ...props
}) {
  const { c, english } = useApp();
  return (
    <TextInput
      accessibilityLabel={translate(english, hint)}
      placeholder={translate(english, hint)}
      placeholderTextColor={c.muted}
      autoCapitalize="none"
      autoCorrect={false}
      keyboardType={keyboard}
      secureTextEntry={secret}
      value={String(value ?? "")}
      onChangeText={
        keyboard === "numeric"
          ? (v) =>
              set(v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15)))
          : set
      }
      multiline={multi}
      style={{
        fontFamily: "Cairo",
        fontSize: 16,
        textAlign: english ? "left" : "right",
        color: c.ink,
        padding: 12,
        backgroundColor: c.bg,
        borderWidth: 1,
        borderColor: c.line,
        minHeight: multi ? 65 : 50,
        maxHeight: multi ? 140 : undefined,
        borderRadius: 14,
      }}
      {...props}
    />
  );
}
export function Avatar({ user, size = 42 }) {
  const { c, english } = useApp(),
    style = {
      height: size,
      width: size,
      borderRadius: size / 2,
      backgroundColor: c.soft,
      alignItems: "center",
      justifyContent: "center",
    };
  return /^https:\/\//.test(user?.avatarUrl) ? (
    <Image source={{ uri: user.avatarUrl }} style={style} />
  ) : (
    <View style={style}>
      <T title>{(user?.displayName || t("ط")).slice(0, 1)}</T>
    </View>
  );
}
export function Person({ user, note }) {
  const { go, hub } = useApp();
  if (!user) return null;
  return (
    <Pressable onPress={() => go("الملف", { id: user.id })}>
      <Row>
        <Avatar user={user} />
        <View style={{ flex: 1 }}>
          <T style={{ fontFamily: "CairoBold" }}>
            {user.displayName}{" "}
            {{ scholar: t("✓ شيخ موثّق"), official: t("✓ رسمي") }[
              hub?.badges?.[user.id]
            ] || ""}
          </T>
          <T small>{note || "@" + user.username}</T>
        </View>
      </Row>
    </Pressable>
  );
}
export function confirm(title, on) {
  Alert.alert(t(title), "", [
    { text: t("إلغاء"), style: "cancel" },
    { text: t("تأكيد"), onPress: () => Promise.resolve().then(on).catch(fail) },
  ]);
}
export function open(url) {
  if (demo) throw Error(t("هذه العملية تحتاج إلى خادم الاختبار"));
  if (!/^https:\/\//i.test(url)) throw Error("الرابط غير آمن");
  return Linking.openURL(url);
}
export const date = dateText;
// بداية جلب البيانات. نتجاهل الرد المتأخر بعد تغيير الشاشة أو المستخدم.
export function Load({ path, children, poll = 0, quiet = false }) {
  const { api, rev, c } = useApp(),
    [state, set] = useState({}),
    [retry, retryNow] = useState(0);
  useEffect(() => {
    let live = true,
      busy = false;
    async function read() {
      if (busy) return;
      busy = true;
      try {
        const data = await api(path);
        if (live) set({ path, data });
      } catch (e) {
        if (live)
          set((prev) =>
            poll && prev.path === path && prev.data
              ? { ...prev, offline: true }
              : { path, error: e.message },
          );
      } finally {
        busy = false;
      }
    }
    read();
    const t =
      poll &&
      setInterval(() => {
        if (AppState.currentState === "active") read();
      }, poll);
    return () => {
      live = false;
      if (t) clearInterval(t);
    };
  }, [path, rev, retry, api, poll]);
  if (state.path !== path) return <ActivityIndicator color={c.accent} />;
  if (state.error)
    return (
      <B on={() => retryNow(retry + 1)} icon="refresh-cw">
        {t(state.error) + t(" • إعادة المحاولة")}
      </B>
    );
  return (
    <>
      {!quiet && Array.isArray(state.data) && !state.data.length && (
        <T small>{t("لا توجد عناصر حاليًا")}</T>
      )}
      {state.offline && (
        <B on={() => retryNow(retry + 1)}>
          {t("تعذر التحديث • إعادة المحاولة")}
        </B>
      )}
      {children(state.data)}
    </>
  );
}
// نهاية جلب البيانات
function Video({ src, onEnd }) {
  const player = useVideoPlayer(src);
  useEffect(() => {
    if (!onEnd) return;
    const listener = player.addListener("playToEnd", onEnd);
    return () => listener.remove();
  }, [player, onEnd]);
  return (
    <VideoView
      player={player}
      style={{ width: "100%", height: 230 }}
      nativeControls
    />
  );
}
function Voice({ src, onEnd }) {
  const player = Audio.useAudioPlayer(src),
    status = Audio.useAudioPlayerStatus(player);
  useEffect(() => {
    if (status.didJustFinish) onEnd?.();
  }, [status.didJustFinish]);
  return (
    <B
      icon={status.playing ? "pause" : "play"}
      on={async () => {
        if (status.playing) player.pause();
        else {
          if (status.didJustFinish || status.currentTime >= status.duration)
            await player.seekTo(0);
          player.play();
        }
      }}
    >
      {t("مقطع صوتي")}
    </B>
  );
}
export function Media({ item, onEnd }) {
  const { token } = useApp(),
    src = mediaSource(item, token);
  if (!src) return null;
  if (
    item.assetId
      ? item.mime?.startsWith("audio")
      : item.audioUrl && !item.imageUrl
  )
    return <Voice src={src} onEnd={onEnd} />;
  if (item.assetId ? item.mime?.startsWith("video") : item.videoUrl)
    return <Video src={src} onEnd={onEnd} />;
  return (
    <>
      <Image
        resizeMode="contain"
        style={{ height: 220, width: "100%", borderRadius: 14 }}
        source={src}
      />
      {item.audioUrl && <Voice src={{ uri: item.audioUrl }} />}
    </>
  );
}
export async function pick(onlyImage = false) {
  if (demo) throw Error(t("هذه العملية تحتاج إلى خادم الاختبار"));
  const r = await Picker.launchImageLibraryAsync({
    mediaTypes: onlyImage ? ["images"] : ["images", "videos"],
    quality: 0.76,
  });
  if (r.canceled) return null;
  const a = r.assets[0];
  return {
    uri: a.uri,
    type: a.mimeType || (a.type === "video" ? "video/mp4" : "image/jpeg"),
    name: a.fileName || "media",
    size: a.fileSize,
  };
}
export async function upload(api, file, room = false) {
  if (!file) return null;
  if (file.size > (room ? 4 : 50) * 1024 * 1024)
    throw Error(room ? "حدّ المرفق 4 ميغابايت" : "حدّ المرفق 50 ميغابايت");
  const form = new FormData();
  form.append("file", { uri: file.uri, type: file.type, name: file.name });
  return api(room ? "/room-media" : "/storage/uploads", form);
}
export function Compose({
  path,
  hint = "اكتب فائدة…",
  initial = "",
  room = false,
  plain = false,
  done,
  send = "نشر",
}) {
  const { api, refresh, user } = useApp(),
    [sending, busy] = useState(false),
    [content, set] = useState(initial),
    [file, attach] = useState(null);
  const rec = Audio.useAudioRecorder(Audio.RecordingPresets.HIGH_QUALITY),
    [recording, record] = useState(false);
  useEffect(
    () => () => {
      Audio.setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    },
    [],
  );
  async function voice() {
    if (demo) throw Error(t("هذه العملية تحتاج إلى خادم الاختبار"));
    if (recording) {
      await rec.stop();
      record(false);
      await Audio.setAudioModeAsync({ allowsRecording: false });
      if (rec.uri)
        attach({ uri: rec.uri, name: "voice.m4a", type: "audio/mp4" });
      return;
    }
    if (!(await Audio.requestRecordingPermissionsAsync()).granted)
      throw Error("اسمح باستخدام الميكروفون");
    await Audio.setAudioModeAsync({
      allowsRecording: true,
      playsInSilentMode: true,
    });
    await rec.prepareToRecordAsync();
    rec.record();
    record(true);
  }
  return (
    <Card>
      <Row style={{ alignItems: "flex-start" }}>
        {path === "/posts" && <Avatar user={user} />}
        <View style={{ flex: 1 }}>
          <Input
            editable={!sending}
            multi
            value={content}
            set={set}
            hint={hint}
            maxLength={room ? 1000 : path === "/stories" ? 500 : 2000}
          />
        </View>
      </Row>
      {file && (
        <>
          {file.type.startsWith("image") ? (
            <Image
              source={{ uri: file.uri }}
              style={{ height: 140, borderRadius: 12 }}
              resizeMode="contain"
            />
          ) : file.type.startsWith("audio") ? (
            <Voice src={{ uri: file.uri }} />
          ) : (
            <Video src={{ uri: file.uri }} />
          )}
          <B
            raw
            disabled={sending || recording}
            icon="x"
            on={() => attach(null)}
          >
            {file.name}
          </B>
        </>
      )}
      <Row>
        {!plain && (
          <>
            <B
              label="إرفاق"
              icon="image"
              disabled={recording || sending}
              on={async () => {
                const f = await pick();
                if (f) attach(f);
              }}
            />
            {(path !== "/posts" || user.gender === "male") && (
              <B
                disabled={sending}
                label="التسجيل"
                icon={recording ? "square" : "mic"}
                on={voice}
              >
                {recording ? "إيقاف" : null}
              </B>
            )}
          </>
        )}
        <B
          solid
          icon="send"
          style={{ flex: 1 }}
          disabled={recording || (!content.trim() && !file)}
          on={async () => {
            busy(true);
            try {
              const media = attachment(await upload(api, file, room), room);
              await api(path, {
                content:
                  content.trim() ||
                  t(file?.type.startsWith("audio") ? "رسالة صوتية" : "مرفق"),
                ...media,
              });
              set("");
              attach(null);
              refresh();
              done?.();
            } finally {
              busy(false);
            }
          }}
        >
          {send}
        </B>
      </Row>
    </Card>
  );
}
