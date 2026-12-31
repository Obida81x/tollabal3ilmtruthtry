// بيانات مصطنعة في الذاكرة فقط. لا تتصل هذه الوحدة بالمنصة ولا تحفظ بيانات الدخول.
const now = () => new Date().toISOString();
const me = {
  id: 1,
  displayName: "عضو تجريبي",
  username: "demo",
  gender: "male",
  isAdmin: true,
  isMainAdmin: true,
  country: "فلسطين",
  bio: "أتابع مجالس الحديث وأشارك فوائد القراءة.",
};
const peer = {
  id: 2,
  displayName: "أحمد",
  username: "ahmad",
  gender: "male",
  bio: "أحب قراءة كتب التفسير.",
};
const posts = [
  "من آداب طلب العلم أن يكتب الطالب ما أشكل عليه ثم يسأل عنه في المجلس. ما طريقتكم في تدوين الفوائد؟",
  "نقرأ اليوم باب النية من كتاب رياض الصالحين. شاركونا ما استفدتم من القراءة.",
].map((content, i) => ({
  id: i + 1,
  content,
  author: i ? me : peer,
  userId: i ? 1 : 2,
  createdAt: now(),
  likeCount: 6 - i,
}));
const stories = [
  {
    user: peer,
    stories: [
      {
        id: 10,
        userId: 2,
        createdAt: now(),
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
        content: "موعدنا مساء اليوم في حلقة القراءة.",
      },
    ],
  },
];
const books = [
  {
    id: 1,
    title: "رياض الصالحين",
    category: "الحديث",
    author: "النووي",
    language: "العربية",
    description: "مختارات من الأحاديث في الآداب والأخلاق.",
  },
  {
    id: 2,
    title: "تيسير الكريم الرحمن",
    category: "التفسير",
    author: "السعدي",
    description: "تفسير للقرآن الكريم.",
  },
];
const meetings = [
  {
    id: 1,
    title: "شرح الأربعين النووية",
    kind: "live",
    scheduledFor: new Date(Date.now() + 3600000).toISOString(),
    durationMinutes: 45,
  },
  { id: 2, title: "آداب طالب العلم", kind: "recorded", durationMinutes: 30 },
];
const quiz = {
  id: 1,
  title: "مراجعة في الحديث",
  subject: "hadith",
  level: "beginner",
  questionCount: 1,
  questions: [
    {
      id: 1,
      prompt: "من جمع كتاب رياض الصالحين؟",
      options: ["النووي", "ابن حجر"],
    },
  ],
};
const group = {
  id: 3,
  name: "حلقة القراءة",
  description: "مناقشة فوائد الدروس",
  gender: "male",
  pinned: true,
};
const hub = {
  saved: [],
  blocked: [],
  alerts: [{ kind: "comment", name: peer.displayName, target: 1, at: now() }],
  stamp: now(),
  badges: { 2: "official" },
};
const direct = [
    { id: 1, userId: 2, content: "هل قرأت درس اليوم؟", createdAt: now() },
  ],
  rooms = [
    { ...direct[0], author: peer, content: "أهلًا بكم في حلقة القراءة" },
  ];
const comments = {
  1: [{ ...direct[0], author: peer, content: "أرتبها حسب أبواب الكتاب." }],
};
let serial = 20;
function unavailable() {
  throw Error("هذه العملية تحتاج إلى خادم الاختبار");
}
function simulate(path, data, method) {
  const [p, q] = path.split("?"),
    id = Number(p.split("/")[2]);
  const term = new URLSearchParams(q || "").get("q") || "";
  const filterPost = row => require("./core").matches(term, row.content,
    p === "/posts" ? row.author.displayName + " " + row.author.username : "");
  const post = posts.find((x) => x.id === id);
  if (p === "/auth/login") return { ...me, token: "local-preview" };
  if (["/visit", "/auth/logout", "/auth/logout-all"].includes(p)) return {};
  if (p === "/availability" && method === "GET")
    return { closed: false, maintenance: false };
  if (p === "/hub") return hub;
  if (p === "/hub/seen") {
    hub.seen = now();
    return {};
  }
  if (p === "/hub/save") {
    hub.saved = hub.saved.filter((i) => i !== data.id);
    if (data.on) hub.saved.push(data.id);
    return {};
  }
  if (p === "/posts" || p === "/stories") {
    const story = p === "/stories";
    if (!data) return story ? stories : posts.filter(filterPost).filter(x => !new URLSearchParams(q || "").has("saved") || hub.saved.includes(x.id));
    const row = {
      id: serial++,
      createdAt: now(),
      author: me,
      userId: 1,
      content: data.content,
      likeCount: 0,
    };
    if (!story) posts.unshift(row);
    else {
      let mine = stories.find((g) => g.user.id === 1);
      if (!mine) {
        mine = { user: me, stories: [] };
        stories.unshift(mine);
      }
      mine.stories.unshift({
        ...row,
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      });
    }
    return row;
  }
  if (p.endsWith("/views")) return [];
  if (post && p.endsWith("/like")) {
    post.likedByMe = !post.likedByMe;
    post.likeCount += post.likedByMe ? 1 : -1;
    return post;
  }
  if (p.endsWith("/comments")) {
    const list = (comments[id] ??= []);
    if (data)
      list.push({
        id: serial++,
        author: me,
        userId: 1,
        content: data.content,
        createdAt: now(),
      });
    return list;
  }
  if (p.startsWith("/posts/") && post && method === "GET") return post;
  if (p === "/profile/posts")
    return { posts: posts.filter((x) => x.userId === 1 && filterPost(x)) };
  if (p === "/direct") return [peer];
  if (p === "/chat/groups" && method === "GET")
    return q === "gender=female" ? [] : [group];
  if (p === "/chat/groups/3") return group;
  if (p === "/chat/groups/3/pin") {
    group.pinned = data.pin;
    return {};
  }
  if (p === "/direct/2" || p === "/chat/groups/3/messages") {
    const items = p === "/direct/2" ? direct : rooms;
    if (data)
      items.push({
        id: serial++,
        userId: 1,
        author: me,
        content: data.content,
        createdAt: now(),
      });
    return items === direct ? { messages: items, peer } : items;
  }
  if (p === "/users" || p === "/admin/users")
    return [me, peer].filter(
      (x) =>
        (x.displayName + x.username + x.country).includes(
          new URLSearchParams(q).get("q") || "",
        ) && !q?.includes("gender=female"),
    );
  if (p === "/users/me" && method === "PATCH") {
    Object.assign(me, data);
    return me;
  }
  if (p.startsWith("/users/")) return id === 1 ? me : peer;
  if (p === "/tests/1/attempt") {
    const correct = data.answers[0] === 0;
    return {
      score: +correct,
      totalQuestions: 1,
      percentage: correct ? 100 : 0,
      results: [
        {
          correctIndex: 0,
          isCorrect: correct,
          explanation: "الكتاب من جمع الإمام النووي.",
        },
      ],
    };
  }
  if (method !== "GET") unavailable();
  const map = {
    "/tests": [quiz],
    "/tests/1": quiz,
    "/tests/leaderboard": [
      { user: peer, bestPercentage: 100, attemptsCount: 1, totalScore: 1 },
    ],
    "/books": books,
    "/meetings": meetings,
    "/dashboard/summary": {
      memberCount: 2,
      bookCount: 2,
      postCount: posts.length,
      meetingCount: 2,
      upcomingMeetings: [meetings[0]],
    },
    "/hub/admin": { cases: [], stats: { members: 2 } },
    "/support/contact-email": { email: "demo@example.invalid" },
  };
  if (p === "/tests" && q && q !== "subject=hadith") return [];
  if (p.startsWith("/books/")) return books.find((x) => x.id === id);
  if (p.startsWith("/meetings/")) return meetings.find((x) => x.id === id);
  return map[p] || [];
}
exports.request = async (path, data, method) =>
  JSON.parse(JSON.stringify(simulate(path, data, method)));
