// نسخ عامة قابلة للقراءة قبل تشغيل React، دون تضمين أي بيانات للأعضاء.
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const source = await readFile("dist/index.html", "utf8");
const origin = "https://tollabal3ilmtruthtry-api-server.vercel.app";
const root = '<div id="root"></div>';
assert(source.includes(root));
const body = (html) => `<div id="root"><main style="max-width:42rem;margin:8vh auto;padding:1rem;font:18px/1.9 sans-serif;color:inherit"><img src="/logo.png" width="68" height="68" alt="" style="border-radius:16px">${html}<footer><a href="/about.html">عن المنصة وآداب المشاركة</a> · <a href="/privacy.html">سياسة الخصوصية</a> · <a href="/terms.html">شروط الاستخدام</a></footer></main></div>`;
const privateShell = source.replace("index, follow", "noindex, follow")
  .replace(/<link rel="canonical"[^>]*>/, "")
  .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, "");
assert(privateShell.includes("noindex, follow"));
await writeFile("dist/app.html", privateShell);
const desc = source.match(/name="description" content="([^"]+)"/)[1];
const title = source.match(/<title>([^<]+)<\/title>/)[1];
await writeFile("dist/index.html",source.replace(root,body(`
<h1>مجتمع طلبة العلم</h1><p>${desc}</p>
<h2>مجالس وحلقات علمية</h2><p>تابع مواعيد الدروس وشارك في النقاش مع زملائك، واطرح أسئلتك في قسم الفتاوى بعد تسجيل الدخول.</p>
<h2>كيف أبدأ في مجتمع طلبة العلم؟</h2><p>بعد إنشاء حسابك، اختر مجلسًا علميًا من جدول الدروس. ابحث عن الكتاب في مكتبة تراث، واقرأ منه قبل المجلس، ثم شارك ما تعلّمته في حلقتك. وللمراجعة، جرّب اختبارات العقيدة والحديث والفقه.</p>
<nav><a href="/register">إنشاء حساب</a> · <a href="/login">تسجيل الدخول</a> · <a href="/download">حمّل تطبيق مجتمع طلبة العلم</a></nav>`)));
const download = source.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, "")
  .replaceAll(title,"تحميل تطبيق مجتمع طلبة العلم للأندرويد وتثبيته على آيفون")
  .replaceAll(desc,"نزّل تطبيق مجتمع طلبة العلم للأندرويد بصيغة APK، أو اتبع خطوات إضافة تطبيق الويب إلى شاشة آيفون وآيباد من Safari.")
  .replaceAll(`"${origin}/"`,`"${origin}/download"`);
assert(download.includes(`rel="canonical" href="${origin}/download"`));
await writeFile("dist/download.html",download.replace(root,body(`
<h1>حمّل تطبيق مجتمع طلبة العلم</h1>
<p>على أندرويد 8 أو أحدث، <a href="/Tollab.apk?v=6" download>نزّل تطبيق طلبة العلم 1.5.0 مباشرة</a>.</p>
<p>على آيفون وآيباد، افتح هذه الصفحة في Safari واختر من قائمة المشاركة «إضافة إلى الشاشة الرئيسية». فعّل «فتح كتطبيق ويب» إذا ظهر ثم اضغط «إضافة».</p>
<a href="/">العودة إلى مجتمع طلبة العلم</a>`)));
