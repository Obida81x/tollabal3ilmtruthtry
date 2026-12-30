// بداية عقد الاتصال. لا ننقل رمز الجهاز إلى روابط الكتب أو خوادم الوسائط العامة.
const site =
  process.env.EXPO_PUBLIC_SITE_URL ||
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
