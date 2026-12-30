import { t, setLocale } from "./language";
import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  AppState,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  Pressable,
  BackHandler,
  ActivityIndicator,
  Alert,
  useColorScheme,
  RefreshControl,
  Image,
} from "react-native";
import { SafeAreaView, SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { Cairo_400Regular } from "@expo-google-fonts/cairo/400Regular";
import { Cairo_700Bold } from "@expo-google-fonts/cairo/700Bold";
import { Amiri_700Bold } from "@expo-google-fonts/amiri/700Bold";
import * as Secure from "expo-secure-store";
import Icon from "@expo/vector-icons/Feather";
import { client, site, demo } from "./core";
import {
  key,
  clear,
  google,
  identity,
  enabled,
  subscribe,
  watchNotifications,
} from "./device";
import {
  light,
  dark,
  Context,
  useApp,
  Card,
  T,
  B,
  Row,
  Input,
  Avatar,
  confirm,
  fail,
  open,
} from "./UI";
import { label, landing } from "./language";
import Community from "./Community";
import Learn from "./Learn";
import Manage from "./Manage";

const tabs = [
  ["الرئيسية", "home"],
  ["الرسائل", "message-circle"],
  ["المجالس", "video"],
  ["المكتبة", "book-open"],
  ["المزيد", "grid"],
];
function Welcome({ change, closed }) {
  const { english, c, language } = useApp(),
    copy = (k) => landing[k][english ? 0 : 1];
  return (
    <>
      <Row style={{ justifyContent: "space-between" }}>
        <B on={language}>{english ? "العربية" : "English"}</B>
        <B on={() => change("دخول")}>{t("دخول")}</B>
      </Row>
      <View style={{ alignItems: "center", paddingVertical: 18, gap: 15 }}>
        <T title style={{ fontSize: 29, textAlign: "center" }}>
          {copy("heroTitleLine1")}
          {"\n"}
          <T title style={{ fontSize: 29, color: c.accent }}>
            {copy("heroTitleLine2")}
          </T>
        </T>
        <T style={{ textAlign: "center", lineHeight: 29, color: c.muted }}>
          {copy("heroBody")}
        </T>
        <Row style={{ justifyContent: "center" }}>
          {!closed && (
            <B
              style={{ backgroundColor: "#efad28" }}
              on={() => change("إنشاء حساب")}
            >
              {copy("enterMajlis")}
            </B>
          )}
          <B on={() => change("دخول")}>{copy("iHaveAccount")}</B>
        </Row>
      </View>
      <T title>{copy("featuresHeading")}</T>
      {[
        ["library", "book-open"],
        ["sittings", "video"],
        ["halaqah", "users"],
        ["tests", "award"],
      ].map(([k, icon]) => (
        <Card key={k}>
          <Row>
            <Icon name={icon} size={22} color={c.accent} />
            <T title style={{ flex: 1 }}>
              {copy("feature." + k + "Title")}
            </T>
          </Row>
          <T>{copy("feature." + k + "Body")}</T>
        </Card>
      ))}
      <Card style={{ backgroundColor: c.accent }}>
        <T
          style={{
            fontFamily: "Amiri",
            fontSize: 23,
            textAlign: "center",
            color: c.contrast,
          }}
        >
          {copy("quote")}
        </T>
        <T small style={{ color: c.contrast }}>
          {copy("quoteSource")}
        </T>
      </Card>
      {!closed && (
        <B solid on={() => change("إنشاء حساب")}>
          {copy("beginJourney")}
        </B>
      )}
    </>
  );
}
function Auth({ login }) {
  const { api, c, english, language, flags } = useApp(),
    [remember, rememberSet] = useState(true),
    [mode, change] = useState("ترحيب"),
    [v, set] = useState({ gender: "male" }),
    [challenge, code] = useState("");
  const reg = mode === "إنشاء حساب",
    reset = mode === "استعادة",
    email = v.email?.trim().toLowerCase();
  const field = (k, hint, secret = false) => (
    <Input
      hint={hint}
      maxLength={
        { code: 6, bio: 280, email: 254, username: 32, displayName: 60 }[k]
      }
      editable={!demo}
      secret={secret}
      value={v[k]}
      set={(t) => {
        set({ ...v, [k]: t });
        if (k === "email") {
          revision.current++;
          code("");
        }
      }}
      keyboard={
        k === "email" ? "email-address" : k === "code" ? "numeric" : "default"
      }
    />
  );
  const revision = useRef(0);
  function switchTo(m) {
    revision.current++;
    change(m);
    set({ gender: "male" });
    code("");
  }
  async function send() {
    if (demo) throw Error(t("هذه العملية تحتاج إلى خادم الاختبار"));
    if (!email || !email.includes("@")) throw Error("تحقق من بريدك الإلكتروني");
    const request = ++revision.current;
    const data = await api(
      reg ? "/auth/register/code" : "/auth/forgot-password",
      { email },
    );
    if (request !== revision.current) return;
    if (data.emailConfigured === false || (reg && !data.challenge))
      throw Error("تعذر إرسال رمز التحقق");
    set((old) => ({ ...old, code: "" }));
    code(reg ? data.challenge : "reset");
    Alert.alert(t("راجع بريدك"), t("أدخل رمز التحقق المرسل إلى بريدك."));
  }
  async function submit() {
    if (demo) {
      if (reg || reset) throw Error(t("هذه العملية تحتاج إلى خادم الاختبار"));
      return login(await api("/auth/login", {}), false);
    }
    if (reg && !/^[a-zA-Z0-9_]{3,32}$/.test(v.username?.trim() || ""))
      throw Error(
        "اسم المستخدم من ٣ إلى ٣٢ حرفًا إنجليزيًا أو رقمًا أو شرطة سفلية",
      );
    if (reg && (v.displayName?.trim().length || 0) < 2)
      throw Error("أدخل الاسم الظاهر");
    if ((reg || reset) && (v.password?.length || 0) < 6)
      throw Error("كلمة المرور ستة أحرف على الأقل");
    if (reset) {
      await api("/auth/reset-password", {
        email,
        code: v.code,
        newPassword: v.password,
      });
      switchTo("دخول");
      return;
    }
    await login(
      await api(
        reg ? "/auth/register" : "/auth/login",
        reg
          ? {
              ...v,
              bio: v.bio?.trim() || undefined,
              country: v.country?.trim() || undefined,
              username: v.username.trim(),
              displayName: v.displayName.trim(),
              email,
              challenge,
            }
          : {
              username: v.username?.trim(),
              password: v.password,
              rememberMe: remember,
            },
      ),
      reg || remember,
    );
  }
  const closed = flags.closed || flags.maintenance;
  return (
    <View style={{ marginTop: 26, gap: 16 }}>
      <Image
        source={require("./icon.png")}
        style={{ alignSelf: "center", width: 80, height: 80, borderRadius: 24 }}
      />
      <T
        style={{
          textAlign: "center",
          fontFamily: "Amiri",
          color: c.accent,
          fontSize: 34,
        }}
      >
        {t("مجتمع طلبة العلم")}
      </T>
      {demo && (
        <B
          solid
          icon="play"
          on={async () => login(await api("/auth/login", {}), false)}
        >
          دخول تجريبي بدون حساب
        </B>
      )}
      {closed && (
        <T>
          {flags.maintenance
            ? t("المنصة قيد الصيانة")
            : t("التسجيل مغلق مؤقتًا")}
        </T>
      )}
      {mode === "ترحيب" ? (
        <Welcome change={switchTo} closed={closed} />
      ) : (
        <Card>
          <Row>
            <B icon="home" label="الرئيسية" on={() => switchTo("ترحيب")} />
            <T title>{label(english, mode)}</T>
            <B on={language}>{english ? "العربية" : "English"}</B>
          </Row>
          {!reset && field("username", "اسم المستخدم")}
          {reg && (
            <>
              {field("displayName", "الاسم الظاهر")}
              {field("country", "البلد")}
              {field("bio", "نبذة")}
              <Row>
                {["male", "female"].map((g) => (
                  <B
                    key={g}
                    solid={v.gender === g}
                    on={() => set({ ...v, gender: g })}
                  >
                    {g === "male" ? "طلاب" : "طالبات"}
                  </B>
                ))}
              </Row>
            </>
          )}
          {(reg || reset) && (
            <>
              {field("email", "البريد الإلكتروني")}
              <B disabled={reg && closed} on={send}>
                {t("إرسال رمز التحقق")}
              </B>
              {field("code", "رمز التحقق")}
            </>
          )}
          {field(
            "password",
            reset ? "كلمة المرور الجديدة" : "كلمة المرور",
            true,
          )}
          {!reg && !reset && (
            <B
              icon={remember ? "check-square" : "square"}
              on={() => rememberSet(!remember)}
            >
              {t("تذكرني")}
            </B>
          )}
          <B
            solid
            on={submit}
            disabled={
              (reg && closed) ||
              ((reg || reset) && (!challenge || v.code?.length !== 6))
            }
          >
            {mode}
          </B>
          {!!google && !reset && (
            <B
              on={async () => {
                const result = await api("/google/native", {
                  idToken: await identity(),
                });
                if (result.signup) {
                  if (closed) throw Error(t("التسجيل مغلق مؤقتًا"));
                  switchTo("إنشاء حساب");
                  set({ gender: "male", email: result.email });
                  Alert.alert(
                    t("أكمل إنشاء حسابك ثم اربط Google من إعدادات الحساب"),
                  );
                  return;
                }
                await login(result);
              }}
            >
              {t("الدخول باستخدام Google")}
            </B>
          )}
          <Row>
            {["دخول", "إنشاء حساب", "استعادة"]
              .filter((m) => m !== mode && (!closed || m !== "إنشاء حساب"))
              .map((m) => (
                <B key={m} on={() => switchTo(m)}>
                  {m === "استعادة" ? "نسيت كلمة المرور؟" : m}
                </B>
              ))}
          </Row>
        </Card>
      )}
      <Row>
        {[
          ["about", "عن المنصة وآداب المشاركة"],
          ["privacy", "سياسة الخصوصية"],
          ["terms", "شروط الاستخدام"],
        ].map(([page, title]) => (
          <B key={page} on={() => open(site + "/" + page + ".html")}>
            {title}
          </B>
        ))}
      </Row>
    </View>
  );
}
function Menu() {
  const { go, user, logout, theme, api, english, language, persistent } =
    useApp();
  return (
    <>
      <Card>
        <Row>
          <Avatar user={user} size={58} />
          <View style={{ flex: 1 }}>
            <T title>{user.displayName}</T>
            <T small>@{user.username}</T>
          </View>
          <B icon="edit" on={() => go("تعديل الحساب")} />
        </Row>
      </Card>
      <Row>
        {[
          "عن المنصة",
          "تحميل التطبيق",
          "التنبيهات",
          "إضافة",
          "الاختبارات",
          "الفتاوى",
          "منشوراتي",
          "المحفوظات",
          "البحث",
          "الدعم",
          "إعدادات الحساب",
          ...(user.isAdmin ? ["الإدارة"] : ["طلب إشراف"]),
        ].map((name) => (
          <B key={name} style={{ width: "48%" }} on={() => go(name)}>
            {name}
          </B>
        ))}
      </Row>
      {enabled && persistent && (
        <B
          icon="bell"
          on={async () => {
            await subscribe(api);
            Alert.alert(t("تم تسجيل الجهاز"));
          }}
        >
          {t("تفعيل تنبيهات الرسائل")}
        </B>
      )}
      <B on={language}>{english ? "العربية" : "English"}</B>
      <B icon="moon" on={theme}>
        {t("تبديل المظهر")}
      </B>
      <B danger on={() => confirm("تسجيل الخروج؟", () => logout(false))}>
        {t("تسجيل الخروج")}
      </B>
    </>
  );
}
const home = { name: "الرئيسية" };
export default function App() {
  const [fonts, err] = useFonts({
    Cairo: Cairo_400Regular,
    CairoBold: Cairo_700Bold,
    Amiri: Amiri_700Bold,
  });
  const scheme = useColorScheme(),
    [english, setEnglish] = useState(false),
    [night, theme] = useState(null),
    c = (night ?? scheme === "dark") ? dark : light;
  const [auth, setAuth] = useState(null),
    [ready, start] = useState(false),
    [problem, problemSet] = useState(""),
    [stack, nav] = useState([home]),
    [rev, bump] = useState(0),
    [hub, h] = useState(null),
    [flags, settings] = useState({}),
    [menu, sheet] = useState(false);
  const token = auth?.token,
    user = auth?.user,
    active = useRef(null);
  const route = stack[stack.length - 1],
    go = (name, args = {}) => {
      sheet(false);
      nav((s) => [...s, { ...args, name }]);
    },
    back = () => nav((s) => (s.length > 1 ? s.slice(0, -1) : [home])),
    tab = (name) => {
      sheet(name === "المزيد");
      if (name !== "المزيد")
        nav(name === home.name ? [home] : [home, { name }]);
    };
  const refresh = () => bump((x) => x + 1);
  const reset = useCallback(async (old) => {
    if (old !== active.current) return;
    active.current = null;
    sheet(false);
    setAuth(null);
    h(null);
    nav([home]);
    await clear();
  }, []);
  const api = React.useMemo(
    () => client(token, (old) => reset(old).catch(fail)),
    [token, reset],
  );
  async function login({ token, ...user }, persistent = true) {
    if (!token || !user.id) throw Error("تعذّر تثبيت الجلسة");
    if (persistent)
      await Secure.setItemAsync(key, token, {
        keychainAccessible: Secure.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
    active.current = token;
    setAuth({ user, token, persistent });
  }
  async function restore() {
    problemSet("");
    try {
      const t = await Secure.getItemAsync(key);
      if (t) {
        const { user } = await client(t)("/auth/me");
        if (user) {
          active.current = t;
          setAuth({ token: t, user, persistent: true });
        } else await clear();
      }
      start(true);
    } catch (e) {
      problemSet(e.message);
    }
  }
  useEffect(() => {
    Secure.getItemAsync("language")
      .then((v) => {
        setLocale(v === "en");
        setEnglish(v === "en");
      })
      .catch(() => {});
    Secure.getItemAsync("theme")
      .then((x) => {
        if (x) theme(x === "dark");
      })
      .catch(() => {});
    restore();
    client()("/visit", {}).catch(() => {});
  }, []);
  useEffect(() => {
    let live = true,
      busy = false;
    async function sync() {
      if (busy) return;
      busy = true;
      try {
        const f = await api("/availability");
        if (!live) return;
        settings(f);
        if (token && (!f.maintenance || user?.isMainAdmin)) {
          const d = await api("/hub");
          if (live) h(d);
        }
      } catch {
      } finally {
        busy = false;
      }
    }
    sync();
    const t = setInterval(() => {
      if (AppState.currentState === "active") sync();
    }, 45000);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") sync();
    });
    return () => {
      live = false;
      clearInterval(t);
      sub.remove();
    };
  }, [api, rev, user?.isMainAdmin]);
  useEffect(() => {
    if (token && auth?.persistent)
      return watchNotifications(() => {
        tab("الرسائل");
        refresh();
      });
  }, [token]);
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (stack.length < 2) return false;
      back();
      return true;
    });
    return () => listener.remove();
  }, [stack]);
  async function logout(all) {
    await api(all ? "/auth/logout-all" : "/auth/logout", {});
    await reset(token);
  }
  const context = {
    user,
    token,
    flags,
    persistent: auth?.persistent,
    c,
    api,
    go,
    back,
    tab,
    route,
    refresh,
    rev,
    hub,
    english,
    language: async () => {
      await Secure.setItemAsync("language", english ? "ar" : "en");
      setLocale(!english);
      setEnglish(!english);
    },
    theme: async () => {
      await Secure.setItemAsync("theme", c === light ? "dark" : "light");
      theme(c === light);
    },
    logout,
    update: (u) =>
      setAuth((a) => (a && a.token === token ? { ...a, user: u } : a)),
  };
  const name = route.name,
    maintenance = flags.maintenance && user && !user.isMainAdmin;
  return (
    <SafeAreaProvider>
      <Context.Provider value={context}>
        <SafeAreaView
          style={{ flex: 1, backgroundColor: c.bg, direction: "ltr" }}
        >
          {demo && user && (
            <T small style={{ textAlign: "center" }}>
              {t("معاينة محلية ببيانات تجريبية")}
            </T>
          )}
          <StatusBar barStyle={c === dark ? "light-content" : "dark-content"} />
          {user && !maintenance && (
            <Row
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                backgroundColor: c.card,
              }}
            >
              {stack.length > 1 ? (
                <B
                  icon={english ? "arrow-left" : "arrow-right"}
                  label="رجوع"
                  on={back}
                />
              ) : (
                <Image
                  source={require("./icon.png")}
                  style={{ width: 42, height: 42, borderRadius: 13 }}
                />
              )}
              <T
                numberOfLines={1}
                style={{
                  flex: 1,
                  fontFamily: "Amiri",
                  fontSize: 24,
                  color: c.accent,
                }}
              >
                {(name === "بلاغ" ? t(route.title) : route.title) ||
                  label(
                    english,
                    name === home.name ? "مجتمع طلبة العلم" : name,
                  )}
              </T>
              <B
                icon="bell"
                label="التنبيهات"
                on={() => go("التنبيهات")}
                solid={hub?.alerts?.some((a) => !hub.seen || a.at > hub.seen)}
              />
              <B icon="search" label="بحث" on={() => go("البحث")} />
              <Pressable onPress={() => go("الملف", { id: user.id })}>
                <Avatar user={user} />
              </Pressable>
            </Row>
          )}
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            {maintenance ? (
              <Card>
                <T title>{t("المنصة قيد الصيانة")}</T>
                <B on={refresh}>{t("إعادة المحاولة")}</B>
                <B on={() => logout(false)}>{t("تسجيل الخروج")}</B>
              </Card>
            ) : user && name === "محادثة" ? (
              <View
                key={[user.id, route.id, route.group].join(":")}
                style={{ flex: 1, gap: 8, padding: 10 }}
              >
                <Community />
              </View>
            ) : (
              <ScrollView
                key={[user?.id, stack.length, name, route.id].join(":")}
                keyboardShouldPersistTaps="handled"
                refreshControl={
                  user ? (
                    <RefreshControl refreshing={false} onRefresh={refresh} />
                  ) : undefined
                }
                contentContainerStyle={{
                  padding: 15,
                  gap: 14,
                  paddingBottom: 45,
                  maxWidth: 760,
                  width: "100%",
                  alignSelf: "center",
                }}
              >
                {problem ? (
                  <B on={restore}>{t("تعذّر استعادة الجلسة • أعد المحاولة")}</B>
                ) : !ready || (!fonts && !err) ? (
                  <ActivityIndicator />
                ) : !user ? (
                  <Auth login={login} />
                ) : name === "المزيد" ? (
                  <Menu />
                ) : (
                  <>
                    <Community />
                    <Learn />
                    <Manage />
                  </>
                )}
              </ScrollView>
            )}
          </KeyboardAvoidingView>
          {!!user && !maintenance && (
            <Modal
              visible={menu}
              animationType="slide"
              transparent
              onRequestClose={() => sheet(false)}
            >
              <View
                style={{
                  flex: 1,
                  justifyContent: "flex-end",
                  backgroundColor: "#0006",
                }}
              >
                <Pressable
                  style={{ flex: 1 }}
                  accessibilityLabel={t("إغلاق")}
                  onPress={() => sheet(false)}
                />
                <View
                  style={{
                    maxHeight: "82%",
                    width: "100%",
                    maxWidth: 600,
                    alignSelf: "center",
                    backgroundColor: c.card,
                    borderTopLeftRadius: 24,
                    borderTopRightRadius: 24,
                    padding: 15,
                    paddingBottom: 32,
                  }}
                >
                  <Row>
                    <B icon="x" label="إغلاق" on={() => sheet(false)} />
                    <T title>{label(english, "المزيد")}</T>
                  </Row>
                  <ScrollView
                    contentContainerStyle={{ gap: 12, paddingTop: 10 }}
                  >
                    <Menu />
                  </ScrollView>
                </View>
              </View>
            </Modal>
          )}
          {user && !maintenance && name !== "محادثة" && (
            <Row
              style={{
                backgroundColor: c.card,
                paddingVertical: 9,
                borderTopColor: c.line,
                borderTopWidth: 1,
                gap: 0,
              }}
            >
              {tabs.map(([n, i]) => (
                <Pressable
                  key={n}
                  accessibilityRole="tab"
                  accessibilityState={{
                    selected: menu ? n === "المزيد" : name === n,
                  }}
                  onPress={() => tab(n)}
                  style={{ flex: 1, alignItems: "center" }}
                >
                  <View
                    style={{
                      padding: 7,
                      borderRadius: 14,
                      backgroundColor: (menu ? n === "المزيد" : name === n)
                        ? c.soft
                        : c.card,
                    }}
                  >
                    <Icon
                      color={
                        (menu ? n === "المزيد" : name === n)
                          ? c.accent
                          : c.muted
                      }
                      size={22}
                      name={i}
                    />
                  </View>
                  <T
                    small
                    style={{
                      fontSize: 11,
                      color: name === n ? c.accent : c.muted,
                    }}
                  >
                    {label(english, n)}
                  </T>
                </Pressable>
              ))}
            </Row>
          )}
        </SafeAreaView>
      </Context.Provider>
    </SafeAreaProvider>
  );
}
