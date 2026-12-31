// بداية وضع عدم الاتصال. لا نخزّن الرسائل أو أي استجابة للأعضاء.
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url);
 if(r.mode!=='navigate'||r.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/')||u.pathname.includes('.'))return;
 event.respondWith(fetch(r).catch(()=>new Response('<!doctype html><html dir="rtl" lang="ar"><meta name="viewport" content="width=device-width,initial-scale=1"><style>@media(prefers-color-scheme:dark){body{background:#171c15!important;color:#f7f4dc!important}}</style><body style="font:18px Arial;text-align:center;padding:20vh 8%;color:#283122;background:#f7f4e9"><h2>مجتمع طلبة العلم</h2><p>تعذّر الاتصال بالمجلس. تأكّد من الإنترنت ثم أعد المحاولة.</p><button style="padding:12px 24px;border:0;border-radius:14px;background:#e2bd75;color:#231d17" onclick="location.reload()">إعادة المحاولة</button></body></html>',{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}})));
});
// نهاية وضع عدم الاتصال
