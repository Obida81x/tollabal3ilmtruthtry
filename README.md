# مجتمع طلبة العلم • Tollab Al3ilm

منصة عربية للتعلّم والمشاركة بين طلبة العلم. يجتمع الطالب مع زملائه في الحلقات، وينشر الفوائد، ويتابع المجالس، ويقرأ الكتب، ويختبر نفسه، ويرسل سؤاله للمفتي. يقرّر صاحب السؤال نشر الإجابة بعد الاطلاع عليها.

[المنصة](https://tollabal3ilmtruthtry-api-server.vercel.app/) · [تحميل التطبيق](https://tollabal3ilmtruthtry-api-server.vercel.app/download) · [تقرير الاستضافة والنقل](docs/HOSTING-AR.md) · [تطوير React Native](https://github.com/Obida81x/tollabal3ilmtruthtry/tree/feature/react-native-2/mobile/native)

## حالة التطبيقات

| الواجهة | الحالة | المصدر |
|---|---|---|
| الويب | React وVite، واجهة عربية وإنجليزية وتثبيت ويب | [students-forum](artifacts/students-forum) |
| أندرويد 1.5.0 | APK منشور بواجهة WebView وإشعارات FCM | [mobile/android](mobile/android) |
| آيفون | تثبيت نسخة الويب من Safari، وتجربة Swift منفصلة | [مشروع Swift](https://github.com/Obida81x/tollabal3ilmtruthtry/tree/feature/ios-1.5.0/mobile/ios) |
| Android وiOS الجديدان | React Native وExpo في فرع تطوير منفصل، بانتظار اختبارات الأجهزة والتوقيع | [دليل التجربة](https://github.com/Obida81x/tollabal3ilmtruthtry/blob/feature/react-native-2/mobile/native/README.md) |

## كيف تعمل المنصة؟

تصل الواجهات إلى خادم Express عبر `/api`. الخادم يُثبت هوية العضو، يتحقق من صلاحياته ويقرأ بياناته من PostgreSQL. يستطيع صاحب الحساب استخدام بيانات دخوله على الأجهزة المختلفة. لكل جهاز جلسة مستقلة.

- **المجتمع** يضم المنشورات والقصص والمشاهدات والتعليقات والمحفوظات والمشاركة والحظر والبلاغات.
- **الرسائل** تشمل الحلقات المثبتة والمحادثات الخاصة والمرفقات. يحدد الخادم نطاق الوصول حسب القسم والدور.
- **التعلم** يشمل المكتبة والمجالس المباشرة والمسجلة والاختبارات ونتائجها ولوحة المتصدرين والفتاوى.
- **الإدارة** تشمل الصلاحيات والإفتاء وطلبات الإشراف ومراجعة تغيير القسم والدعم والصيانة وروابط المتاجر.

| المسار | وظيفته |
|---|---|
| [artifacts/api-server/src](artifacts/api-server/src) | الخادم ومسارات HTTP والتحقق والبريد والتخزين والإشعارات |
| [lib/db](lib/db) | مخطط Drizzle واتصال PostgreSQL وترقيات SQL |
| [lib/api-spec/openapi.yaml](lib/api-spec/openapi.yaml) | مواصفات العمليات الموصوفة. راجع [المسارات](artifacts/api-server/src/routes/index.ts) أيضًا للعمليات الأحدث |
| [lib/api-zod](lib/api-zod) و[lib/api-client-react](lib/api-client-react) | التحقق والعميل المشترك للويب |
| [vercel.json](vercel.json) | بناء الواجهة وتوجيه API وصفحة التحميل |

## بدء التطوير

يتطلب جذر المستودع Node.js حديثًا وpnpm بالإصدار المحدد في package.json. الأوامر التالية من الجذر بعد إعداد قاعدة اختبار مستعادة وأسرار بيئة التطوير كما في [التقرير](docs/HOSTING-AR.md). تشغيل الخادم ينفّذ SQL عند الإقلاع. لا تستخدم اتصال الإنتاج للتجربة.

```sh
corepack enable
pnpm --version
pnpm install --frozen-lockfile
pnpm --filter @workspace/db exec tsc -b
pnpm --filter @workspace/api-zod exec tsc -b
pnpm --filter @workspace/api-server run build
pnpm --filter @workspace/students-forum run build
```

شغّل الخادم عبر `pnpm --filter @workspace/api-server run start` مع PORT وNODE_ENV وDATABASE_URL وSESSION_SECRET. للواجهة استخدم `pnpm --filter @workspace/students-forum run dev` في طرفية أخرى مع المنفذ 5173. وفّر وكيلًا لمسار /api على نفس الأصل كما في الإنتاج، فإعداد Vite الحالي لا يضيفه تلقائيًا. لا تنسخ مفاتيح الخادم إلى تطبيقات العميل.

لتشغيل تطبيق الهاتف اتبع [تعليمات الفرع](https://github.com/Obida81x/tollabal3ilmtruthtry/tree/feature/react-native-2/mobile/native). يستخدم npm داخل مجلده فقط. أبقِ ملفات التوقيع والنسخ الاحتياطية وملفات البيئة خارج Git.

## قبل الإصدار

شغّل `pnpm run typecheck` وفحوص الخدمة المذكورة في التقرير. اختبر دخول حسابين تجريبيين، عزل الأقسام، صلاحيات الإدارة، استرجاع الجلسة، وصول الرسائل وفتح المرفقات. لا تحدّث رابط APK أو رقم الإصدار قبل التحقق من التوقيع واختبار الترقية على جهاز يحمل النسخة السابقة.
