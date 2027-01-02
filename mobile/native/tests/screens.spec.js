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
beforeEach(() => {
  jest.spyOn(global, "fetch").mockImplementation(async () => ({
    ok: true,
    text: async () => JSON.stringify({ maintenance: false, closed: false }),
  }));
});
afterEach(() => jest.restoreAllMocks());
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
  "/turath/2": {id:2,title:"Book",pages:2,toc:[],parts:[]},
  "/turath/2/page/1": {text:"Reading"},
  "/meetings/2": {
    id: 2,
    kind: "live",
    title: "مجلس",
    liveUrl: "https://meet.google.com/example",
  },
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
test("واجهة الترحيب", () => check(<App />, "مجلس هادئ"));
test("الانتقال من الترحيب إلى تسجيل الدخول", async () => {
  let tree;
  await act(async () => {
    tree = Renderer.create(<App />);
  });
  try {
    await act(async () =>
      tree.root
        .findAllByType(B)
        .find((b) => b.props.children === "دخول")
        .props.on(),
    );
    expect(JSON.stringify(tree.toJSON())).toContain("اسم المستخدم");
  } finally {
    await act(async () => tree.unmount());
  }
});
const routes = [
  "عن المنصة",
  "البحث",
  "المحفوظات",
  "بلاغ",
  "المتصدرون",
  "أسئلتي",
  "المحظورون",
  "كلمة المرور",
  "البريد",
  "تغيير القسم",
  "الإجابة",
  "إدارة الأعضاء",
  "طلبات الإشراف",
  "تفاصيل الكتاب",
  "تفاصيل المجلس",
  "المفتون",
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
];
test.each(routes)("%s", async (name) => {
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
import { B, Compose, Input } from "../UI";
import { AppState } from "react-native";
async function renderRoute(route, fixture, run, member = user) {
  const api = jest.fn(async (p) => fixture[p] ?? []),
    go = jest.fn(),
    refresh = jest.fn();
  const value = {
    c: light,
    user: member,
    route,
    api,
    go,
    refresh,
    back: jest.fn(),
    rev: 1,
    hub: { blocked: [], saved: [] },
  };
  let tree;
  await act(async () => {
    tree = Renderer.create(
      <Context.Provider value={value}>
        <Community />
        <Learn />
        <Manage />
      </Context.Provider>,
    );
  });
  try {
    await run({
      root: tree.root,
      go,
      api,
      refresh,
      output: () => JSON.stringify(tree.toJSON()),
      press: async (label) => {
        const button = tree.root
          .findAllByType(B)
          .find((b) => b.props.label === label || b.props.children === label);
        expect(button).toBeDefined();
        await act(async () => {
          await button.props.on();
        });
      },
    });
  } finally {
    await act(async () => tree.unmount());
  }
}
test("مراجعة حلقة خارج القسم دون حقل إرسال", async () =>
  renderRoute(
    { name: "محادثة", id: 4, group: true },
    {
      "/chat/groups/4": { gender: "female" },
      "/chat/groups/4/messages": [post],
    },
    ({ root, output }) => {
      expect(root.findAllByType(Compose)).toHaveLength(0);
      expect(output()).toContain("للقراءة فقط");
    },
  ));
test("ترتيب المحادثة والإرسال في القسم الصحيح", async () =>
  renderRoute(
    { name: "محادثة", id: 4, group: true },
    {
      "/chat/groups/4": { gender: "male" },
      "/chat/groups/4/messages": [post, { ...post, id: 3, content: "ثانية" }],
    },
    ({ root, output }) => {
      expect(root.findByType(Compose).props.path).toBe(
        "/chat/groups/4/messages",
      );
      expect(output().indexOf("فائدة")).toBeLessThan(output().indexOf("ثانية"));
    },
  ));
test("لا تسجل القصة التالية حتى الانتقال إليها", async () => {
  const prev = AppState.currentState;
  AppState.currentState = "active";
  const owner = { ...user, id: 9 },
    story = { ...post, userId: 9, expiresAt: "2099-01-01" };
  try {
    await renderRoute(
      { name: "القصص", owner },
      {
        "/stories": [
          {
            user: owner,
            stories: [{ ...story, id: 3, content: "الثانية" }, story],
          },
        ],
      },
      async ({ api, output, press }) => {
        expect(output()).not.toContain("الثانية");
        expect(api).toHaveBeenCalledWith("/stories/2/views", {});
        expect(api).not.toHaveBeenCalledWith("/stories/3/views", {});
        await press("التالي");
        expect(output()).toContain("الثانية");
        expect(api).toHaveBeenCalledWith("/stories/3/views", {});
      },
    );
  } finally {
    AppState.currentState = prev;
  }
});
test("اختيار تصنيف وفتح تفاصيل الكتاب", () =>
  renderRoute(
    { name: "المكتبة" },
    {
      "/turath?q=&cat=&pdf=0&offset=0":{categories:["الحديث"],count:1,items:[{title:"كتاب أول",id:1}]},
      ["/turath?q=&cat="+encodeURIComponent("الحديث")+"&pdf=0&offset=0"]:{categories:["الحديث"],count:1,items:[{title:"كتاب ثان",id:2}]},
    },
    async ({ press, go, output }) => {
      await press("الحديث");
      expect(output()).not.toContain("كتاب أول");
      await press("التفاصيل");
      expect(go).toHaveBeenCalledWith("تفاصيل الكتاب", { id: 2 });
    },
  ));
test("الانتقال من تنبيه مجلس إلى المجلس المقصود", () =>
  renderRoute(
    { name: "التنبيهات" },
    { "/hub": { alerts: [{ kind: "meeting", name: "الدرس", target: 4 }] } },
    async ({ root, go }) => {
      await act(async () =>
        root
          .findAllByType(B)
          .find((b) => String(b.props.children).includes("الدرس"))
          .props.on(),
      );
      expect(go).toHaveBeenCalledWith(
        "تفاصيل المجلس",
        expect.objectContaining({ id: 4 }),
      );
    },
  ));
test("مشاركة قصة في مسودة خاصة", () =>
  renderRoute(
    { name: "مشاركة", kind: "story", id: 7 },
    { "/direct": [{ id: 3, displayName: "علي" }] },
    async ({ root, go }) => {
      const target = root.findAll(
        (x) =>
          x.props?.accessibilityRole === "button" &&
          x.props.onPress &&
          x.props.style?.flex === 1,
      )[0];
      await act(async () => target.props.onPress());
      expect(go).toHaveBeenCalledWith(
        "محادثة",
        expect.objectContaining({
          initial: expect.stringMatching(/home\?story=7$/),
        }),
      );
    },
  ));
test("إعادة الاختبار بعد التصحيح من الخادم", () =>
  renderRoute(
    { name: "الاختبار", id: 2 },
    {
      "/tests/2": { id: 2, questions: [{ id: 8, options: ["أ", "ب"] }] },
      "/tests/2/attempt": {
        score: 1,
        totalQuestions: 1,
        percentage: 100,
        results: [{ correctIndex: 1, isCorrect: true }],
      },
    },
    async ({ api, output, press }) => {
      await press("ب");
      await press("تسليم الإجابات");
      expect(api).toHaveBeenCalledWith("/tests/2/attempt", { answers: [1] });
      expect(output()).toContain("إجابة صحيحة");
      await press("إعادة الاختبار");
      expect(output()).not.toContain("إجابة صحيحة");
    },
  ));
test("منشورات القسم تراعي قيد التسجيل الصوتي", () =>
  renderRoute(
    { name: "الرئيسية" },
    data,
    ({ root }) =>
      expect(
        root.findAllByType(B).some((b) => b.props.label === "التسجيل"),
      ).toBe(false),
    { ...user, gender: "female" },
  ));
test("قائمة المفتين تعرض العضو لا سجل التكليف", () =>
  renderRoute(
    { name: "المفتون" },
    {
      "/admin/muftis": [
        {
          id: 88,
          userId: 3,
          user: { id: 3, username: "test", displayName: "اسم المفتي" },
        },
      ],
    },
    ({ output }) => expect(output()).toContain("اسم المفتي"),
  ));
test("التسجيل المغلق يبقي الدخول متاحًا", async () => {
  global.fetch.mockImplementation(async () => ({
    ok: true,
    text: async () => JSON.stringify({ closed: true, maintenance: false }),
  }));
  let tree;
  await act(async () => {
    tree = Renderer.create(<App />);
  });
  try {
    const page = JSON.stringify(tree.toJSON());
    expect(page).toContain("التسجيل مغلق");
    expect(page).toContain("لديّ حساب");
    expect(page).not.toContain("ادخل المجلس");
  } finally {
    await act(async () => tree.unmount());
  }
});
import { setLocale, label, en } from "../language";
test.each(routes)("English • %s", async (name) => {
  const member = { ...user, displayName: "Sample" };
  const fixtures = {
    "/availability": { closed: true, maintenance: false },
    "/posts": [{ ...post, content: "Example", author: member }],
    "/users/2": member,
    "/direct/2": { peer: member, messages: [] },
    "/tests/2": {
      questions: [{ id: 2, options: ["A", "B"], prompt: "Sample" }],
    },
    "/turath/2": {id:2,title:"Book",pages:2,toc:[],parts:[]},
  "/turath/2/page/1": {text:"Reading"},
    "/meetings/2": { title: "Class" },
    "/hub": { alerts: [] },
    "/hub/admin?offset=0": { stats: { members: 1 }, cases: [] },
    "/profile/posts": { posts: [] },
    "/dashboard/summary": { upcomingMeetings: [] },
  };
  const value = {
    user: member,
    hub: { saved: [], blocked: [] },
    route: { name, id: 2, owner: member },
    english: true,
    c: light,
    api: async (p) => fixtures[p] || [],
  };
  let tree;
  setLocale(true);
  try {
    await act(async () => {
      tree = Renderer.create(
        <Context.Provider value={value}>
          <Community />
          <Manage />
          <Learn />
        </Context.Provider>,
      );
    });
    const words = [];
    function walk(n) {
      if (typeof n === "string") words.push(n);
      else if (Array.isArray(n)) n.forEach(walk);
      else if (n?.props) {
        words.push(n.props.placeholder, n.props.accessibilityLabel);
        walk(n.children);
      }
    }
    walk(tree.toJSON());
    expect(words.filter((x) => /[ء-ي]/.test(x))).toEqual([]);
    expect(label(true, name)).not.toMatch(/[ء-ي]/);
  } finally {
    setLocale(false);
    await act(async () => tree?.unmount());
  }
});
test("English preserves Arabic names, quiz options and member posts", async () => {
  setLocale(true);
  try {
    const value = {
      user,
      route: { name: "الرئيسية" },
      english: true,
      c: light,
      hub: { blocked: [], saved: [] },
      api: async (p) =>
        p === "/posts"
          ? [
              {
                ...post,
                content: "الإدارة",
                author: { ...user, displayName: "حفظ" },
              },
            ]
          : [],
    };
    await check(
      <Context.Provider value={value}>
        <Community />
      </Context.Provider>,
      "الإدارة",
    );
    await check(
      <Context.Provider
        value={{
          ...value,
          route: { name: "الاختبار", id: 1 },
          api: async () => ({
            questions: [{ id: 1, options: ["رسالة", "حفظ"] }],
          }),
        }}
      >
        <Learn />
      </Context.Provider>,
      "حفظ",
    );
    expect(
      Object.values(en).filter((s) => /[ء-ي]/.test(s) && s !== "العربية"),
    ).toEqual([]);
  } finally {
    setLocale(false);
  }
});

test("التنقل في صفحات تراث داخل القارئ",()=>renderRoute({name:"تفاصيل الكتاب",id:2},{
 "/turath/2": {id:2,title:"Book",pages:2,toc:[],parts:[]},
 "/turath/2/page/1": {text:"first page"},
 "/turath/2/page/2": {text:"second page"}
},async({press,output})=>{
 expect(output()).toContain("first page");
 await press("التالي");
 expect(output()).toContain("second page");
}));
test("قائمة الكتب المخفية للمشرف الرئيسي فقط",async()=>{
 const data={"/turath/manage/hidden?q=&cat=&pdf=0&offset=0":{count:1,items:[{title:"نسخة مخفية",id:2}]}};
 await renderRoute({name:"المكتبة"},data,async({output})=>expect(output()).not.toContain("الكتب المخفية"),{...user,isAdmin:true,isMainAdmin:false});
 await renderRoute({name:"المكتبة"},data,async({press,output})=>{
 await press("الكتب المخفية");
 expect(output()).toContain("نسخة مخفية");
 expect(output()).toContain("إعادة إظهار");
 expect(output()).not.toContain("التفاصيل");
 },{...user,isAdmin:true,isMainAdmin:true});
});
