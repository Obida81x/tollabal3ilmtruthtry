// بداية عقد الاتصال. لا ننقل رمز الجهاز إلى روابط الكتب أو خوادم الوسائط العامة.
const demo = process.env.EXPO_PUBLIC_TOLLAB_DEMO === "1";
const site = demo
  ? "https://preview.invalid"
  : process.env.EXPO_PUBLIC_SITE_URL ||
    "https://tollabal3ilmtruthtry-api-server.vercel.app";
if (!/^https:\/\/[a-z\d.-]+(:\d+)?$/i.test(site))
  throw Error("Invalid site origin");
const api = site + "/api";
const label = {
  401: "تحقق من اسم المستخدم وكلمة المرور أو سجّل الدخول مجددًا",
  403: "لا تملك الصلاحية",
  409: "الطلب مكرر أو تغيّرت البيانات",
  413: "الملف كبير",
  415: "نوع الملف غير مدعوم",
  429: "انتظر قليلًا قبل المحاولة مجددًا",
  503: "الخدمة غير متاحة مؤقتًا",
};
function client(token, expired) {
  return async (path, data, method = data === undefined ? "GET" : "POST") => {
    if (!/^\/[a-z][\w/-]*(\?[^#]*)?$/i.test(path)) throw Error("مسار غير صالح");
    if (demo) return require("./demo").request(path, data, method);
    const file = data instanceof FormData;
    const headers = { Accept: "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    if (data !== undefined && !file)
      headers["Content-Type"] = "application/json";
    const ctl = new AbortController(),
      timer = setTimeout(() => ctl.abort(), 90000);
    try {
      const r = await fetch(api + path, {
        method,
        credentials: "omit",
        headers,
        body: file ? data : JSON.stringify(data),
        signal: ctl.signal,
      });
      const raw = await r.text();
      let body = null;
      try {
        body = JSON.parse(raw);
      } catch {}
      if (!r.ok) {
        if (r.status === 401 && token) expired?.(token);
        throw Error(
          (r.status === 409 && body?.error?.includes("Google")
            ? body.error
            : label[r.status]) ||
            String(body?.error || "تعذّر تنفيذ الطلب، راجع الحقول").slice(
              0,
              160,
            ),
        );
      }
      if (body === null && method === "GET") throw Error("استجابة غير متوقعة");
      return body;
    } finally {
      clearTimeout(timer);
    }
  };
}
function attachment(upload, room) {
  if (!upload) return {};
  if (room) return { assetId: upload.id };
  if (!["video", "audio", "image"].includes(upload.kind) || !upload.url)
    throw Error("تعذّر قراءة الوسائط");
  return { [upload.kind + "Url"]: upload.url };
}
function attempt(questions, selected) {
  const answers = questions.map((q) => selected[q.id]);
  if (
    answers.some(
      (n, i) =>
        !Number.isInteger(n) || n < 0 || n >= questions[i].options.length,
    )
  )
    throw Error("أجب عن جميع الأسئلة أولًا");
  return { answers };
}
function mediaSource(item, token) {
  if (item.assetId && /^[a-z0-9-]+$/i.test(item.assetId) && token)
    return {
      uri: api + "/room-media/" + item.assetId,
      headers: { Authorization: "Bearer " + token },
    };
  const uri = item.imageUrl || item.videoUrl || item.audioUrl;
  if (/^https:\/\//i.test(uri)) return { uri };
  if (/^\/api\/storage\/objects\//.test(uri)) return { uri: site + uri };
}
module.exports = { site, api, client, attachment, attempt, mediaSource };
// نهاية عقد الاتصال

// مسارات المشاركة الداخلية محصورة في روابط الموقع نفسه.
function sharedRoute(text) {
  const url = text?.trim();
  if (!url?.startsWith(site + "/")) return null;
  const path = url.slice(site.length);
  const m =
    /^\/(benefit\/|home\?story=|library\/turath\/|sessions\/|tests\/|profile\/)([1-9]\d*)$/.exec(
      path,
    );
  if (!m || !Number.isSafeInteger(+m[2])) return null;
  return {
    name: {
      "benefit/": "التعليقات",
      "home?story=": "القصص",
      "library/turath/": "تفاصيل الكتاب",
      "sessions/": "تفاصيل المجلس",
      "tests/": "الاختبار",
      "profile/": "الملف",
    }[m[1]],
    id: +m[2],
  };
}
function storyList(groups, blocked = [], now = Date.now()) {
  return groups
    .filter((g) => !blocked.some((b) => b.id === g.user.id))
    .flatMap((g) =>
      [...g.stories]
        .reverse()
        .filter((s) => Date.parse(s.expiresAt) > now)
        .map((s) => ({ ...s, user: g.user })),
    );
}
function inbox(groups, peers, q, blocked = []) {
  const term = q.trim().toLowerCase();
  return [
    ...groups.map((g) => ({ ...g, group: true })),
    ...peers
      .filter((p) => !blocked.some((b) => b.id === p.id))
      .map((p) => ({ ...p, group: false })),
  ]
    .filter((r) =>
      [r.name, r.description, r.displayName, r.username]
        .join(" ")
        .toLowerCase()
        .includes(term),
    )
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
}
// نطبّع نص البحث فقط، وتبقى عناوين الكتب والمنشورات كما كتبها أصحابها.
function matches(term, ...fields) {
  const fold = text => text.toLowerCase().replace(/[ـً-ٰٟ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي");
  const text = fold(fields.join(" "));
  return fold(term).trim().split(/\s+/).every(word => text.includes(word));
}
function turath(term="",cat="",pdf=false,offset=0,hidden=false) {
  return (hidden?"/turath/manage/hidden":"/turath")+"?q="+encodeURIComponent(term.trim())+"&cat="+encodeURIComponent(cat)+"&pdf="+(pdf?"1":"0")+"&offset="+offset;
}
function canReply(member, author) {
  return ["male", "female"].includes(member?.gender) && member.gender === author?.gender;
}
function catalog(rows, books, term, filter) {
  return rows.filter(
    (x) =>
      (!filter || (books ? x.category : x.kind) === filter) &&
      matches(term, x.title, x.author, x.scholar, x.category, x.description),
  );
}
Object.assign(module.exports, { sharedRoute, storyList, inbox, catalog, matches, turath, canReply });
module.exports.demo = demo;
