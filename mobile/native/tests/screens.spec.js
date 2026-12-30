import React from "react";
import Renderer, { act } from "react-test-renderer";
import { Context, light } from "../UI";
import Community from "../Community";
import Learn from "../Learn";
import Manage from "../Manage";
import App from "../App";
jest.mock("expo-secure-store", () => ({ getItemAsync: async () => null }));
jest.mock("expo-font", () => ({
  useFonts: () => [true],
  isLoaded: () => true,
  loadAsync: async () => {},
}));
jest.mock("@expo/vector-icons/Feather", () => "Icon");
jest.mock("expo-audio", () => ({
  useAudioRecorder: () => ({}),
  RecordingPresets: { HIGH_QUALITY: {} },
  setAudioModeAsync: async () => {},
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaProvider: "Provider",
  SafeAreaView: "SafeArea",
}));
global.IS_REACT_ACT_ENVIRONMENT = true;
const user = {
  id: 1,
  displayName: "محمد",
  gender: "male",
  username: "demo",
  isAdmin: true,
  isMainAdmin: true,
};
const post = { id: 2, author: user, userId: 1, content: "فائدة", likeCount: 0 };
const data = {
  "/dashboard/summary": { upcomingMeetings: [] },
  "/posts": [post],
  "/posts/2": post,
  "/stories": [{ user, stories: [post] }],
  "/users/2": user,
  "/tests/2": { questions: [{ options: ["أ", "ب"], prompt: "سؤال", id: 1 }] },
  "/hub": { alerts: [] },
  "/direct/2": { messages: [post], peer: user },
  "/profile/posts": { posts: [post] },
  "/hub/admin?offset=0": { cases: [], stats: {} },
  "/support/contact-email": { email: "test@example.com" },
};
async function check(element, expected) {
  let tree;
  await act(async () => {
    tree = Renderer.create(element);
  });
  expect(tree.toJSON()).toBeTruthy();
  if (expected) expect(JSON.stringify(tree.toJSON())).toContain(expected);
  await act(async () => tree.unmount());
}
test("دخول", () => check(<App />, "اسم المستخدم"));
test.each([
  "عن المنصة",
  "تحميل التطبيق",
  "الرئيسية",
  "الرسائل",
  "إضافة",
  "التنبيهات",
  "التعليقات",
  "الملف",
  "القصص",
  "محادثة",
  "مشاركة",
  "منشوراتي",
  "المكتبة",
  "المجالس",
  "الاختبار",
  "الاختبارات",
  "الفتاوى",
  "سؤال جديد",
  "الإدارة",
  "التشغيل",
  "طلبات القسم",
  "البلاغات",
  "المتاجر",
  "إدارة كتاب",
  "إدارة مجلس",
  "إعدادات الحساب",
  "تعديل الحساب",
  "الدعم",
  "صندوق الدعم",
  "اختبار جديد",
  "طلب إشراف",
  "حلقة جديدة",
])("%s", async (name) => {
  const value = {
    c: light,
    route: { name, id: 2, owner: user },
    hub: { saved: [], blocked: [] },
    user,
    api: async (path) => data[path] || [],
    rev: 1,
  };
  await check(
    <Context.Provider value={value}>
      <Community />
      <Learn />
      <Manage />
    </Context.Provider>,
    name === "الرئيسية" ? "فائدة" : undefined,
  );
});
