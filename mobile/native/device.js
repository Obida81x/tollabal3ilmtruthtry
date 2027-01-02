import { label } from "./language";
import Constants from "expo-constants";
import { Platform } from "react-native";
import * as Secure from "expo-secure-store";
import { client, site, demo } from "./core";
export const key = "session." + new URL(site).hostname;
const build = !demo && Constants.executionEnvironment !== "storeClient";
export const enabled = build && Constants.expoConfig?.extra?.[Platform.OS];
export const google =
  build &&
  process.env.EXPO_PUBLIC_GOOGLE_WEB_ID &&
  (Platform.OS === "android" || process.env.EXPO_PUBLIC_GOOGLE_IOS_ID);
export async function identity() {
  const { GoogleSignin } = require("@react-native-google-signin/google-signin");
  GoogleSignin.configure({
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_ID,
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_ID,
  });
  if (Platform.OS === "android") await GoogleSignin.hasPlayServices();
  const result = await GoogleSignin.signIn();
  if (!result.data?.idToken) throw Error("لم يكتمل اختيار حساب Google");
  return result.data.idToken;
}
// بداية ربط التنبيهات بالجلسة الحالية دون إرسال نص الرسالة في التنبيه
let messaging, service, alerts;
async function receive(message, foreground = false) {
  if (!foreground && Platform.OS === "ios" && message.notification) return;
  if (message.data?.event !== "refresh") return;
  const token = await Secure.getItemAsync(key);
  if (!token || (await Secure.getItemAsync(key + ".push")) !== "yes") return;
  const state = await client(token)("/hub/mobile");
  if (
    state.alerts.some((a) => a.at > state.seen) &&
    token === (await Secure.getItemAsync(key))
  ) {
    const english = (await Secure.getItemAsync("language")) === "en";
    await alerts.scheduleNotificationAsync({
      content: {
        data: { event: "refresh" },
        title: label(english, "مجتمع طلبة العلم"),
        body: label(english, "لديك رسائل جديدة"),
      },
      trigger: null,
    });
  }
}
export function setup() {
  if (!enabled) return;
  alerts = require("expo-notifications");
  messaging = require("@react-native-firebase/messaging");
  service = messaging.getMessaging();
  alerts.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  messaging.setBackgroundMessageHandler(service, (m) =>
    receive(m).catch(() => {}),
  );
  messaging.onMessage(service, (m) => receive(m, true).catch(() => {}));
  messaging.onTokenRefresh(service, async (token) => {
    const auth = await Secure.getItemAsync(key);
    if (auth && (await Secure.getItemAsync(key + ".push")) === "yes")
      await client(auth)("/hub/push", { token }).catch(() => {});
  });
}
export async function subscribe(api) {
  if (!enabled) throw Error("يلزم بناء مهيأ بملف Firebase");
  if (Platform.OS === "android")
    await alerts.setNotificationChannelAsync("default", {
      name: label((await Secure.getItemAsync("language")) === "en", "الرسائل"),
      importance: 4,
    });
  if (!(await alerts.requestPermissionsAsync()).granted)
    throw Error("اسمح بالتنبيهات من الإعدادات");
  await api("/hub/push", { token: await messaging.getToken(service) });
  await Secure.setItemAsync(key + ".push", "yes");
}
export async function clear() {
  await Secure.deleteItemAsync(key);
  await Secure.deleteItemAsync(key + ".push");
  if (enabled) await alerts.dismissAllNotificationsAsync().catch(() => {});
}
// نهاية التنبيهات

// فتح الرسائل من الإشعار دون استخراج معرّفات محادثات من بيانات خارجية.
export function watchNotifications(open) {
  if (!enabled || !alerts) return;
  let live = true;
  const receiveTap = (r) => {
    if (live && r?.notification?.request?.content?.data?.event === "refresh") {
      alerts.clearLastNotificationResponse();
      open();
    }
  };
  const response = alerts.addNotificationResponseReceivedListener(receiveTap);
  receiveTap(alerts.getLastNotificationResponse());
  const fromFirebase = (m) => {
    if (live && m?.data?.event === "refresh") open();
  };
  const off = messaging.onNotificationOpenedApp(service, fromFirebase);
  messaging
    .getInitialNotification(service)
    .then(fromFirebase)
    .catch(() => {});
  return () => {
    live = false;
    response.remove();
    off();
  };
}
