package org.tollabal3ilm.community;
import android.app.*;
import android.app.job.*;
import java.io.*;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.webkit.*;
import android.widget.*;
import java.util.Arrays;

// بداية التطبيق. نحتفظ بجلسة الموقع في مخزن ملفات الارتباط الخاص بالتطبيق.
public final class MainActivity extends Activity {
    static final String SITE="https://tollabal3ilmtruthtry-api-server.vercel.app";
    private WebView web;
    private ValueCallback<Uri[]> upload;
    private PermissionRequest recording;
    private boolean internal(Uri u) {
        return u!=null && "https".equals(u.getScheme()) && (SITE.substring(8).equals(u.getEncodedAuthority())||(SITE.substring(8)+":443").equals(u.getEncodedAuthority()));
    }
    private void external(Uri u) {
        if (!"https".equals(u.getScheme())) return;
        try {startActivity(new Intent(Intent.ACTION_VIEW,u));}
        catch(ActivityNotFoundException e){Toast.makeText(this,"تعذّر فتح الرابط",Toast.LENGTH_SHORT).show();}
    }
    protected void onCreate(Bundle state){
        super.onCreate(state);
        FrameLayout frame=new FrameLayout(this);
        frame.setBackgroundColor(Color.parseColor("#003D39"));
        frame.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
        web=new WebView(this);
        frame.addView(web);
        setContentView(frame);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString()+" TollabMobile/"+BuildConfig.VERSION_CODE);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebViewClient(new WebViewClient(){
            public void doUpdateVisitedHistory(WebView w,String url,boolean reload){if(internal(Uri.parse(url)))Push.sync(MainActivity.this);}
            public void onPageFinished(WebView w,String url){if(internal(Uri.parse(url)))Push.sync(MainActivity.this);}
            public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){
                if(!req.isForMainFrame())return false;
                Uri u=req.getUrl();
                if(internal(u)&&"/register".equals(u.getPath())&&"1".equals(u.getQueryParameter("browser"))&&req.hasGesture()){external(u);return true;}
                if("tollab".equals(u.getScheme())&&"record".equals(u.getHost())){
                    if(req.hasGesture()&&w.getUrl()!=null&&internal(Uri.parse(w.getUrl()))&&u.getPath()!=null&&u.getPath().matches("/[a-f0-9]{32}"))askVoice(u.getPath().substring(1));
                    return true;
                }
                if(internal(u)&&!u.getPath().endsWith(".apk"))return false;
                if(req.hasGesture())external(u);
                return true;
            }
            public void onReceivedError(WebView w,WebResourceRequest req,WebResourceError error){
                if(req.isForMainFrame()&&!isFinishing())new AlertDialog.Builder(MainActivity.this)
                  .setMessage("تعذر تحميل المجلس. تحقّق من اتصال الإنترنت.")
                  .setPositiveButton("إعادة المحاولة",(dialog,which)->web.loadUrl(SITE+"/"))
                  .setNegativeButton("إغلاق",null).show();
            }
        });
        // بداية اختيار الملفات ومنح الميكروفون عند طلب التسجيل من الموقع فقط
        web.setWebChromeClient(new WebChromeClient(){
            public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams params){
                if(upload!=null||w.getUrl()==null||!internal(Uri.parse(w.getUrl())))return false;
                upload=cb;
                Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                pick.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"audio/*","image/*","video/*","application/pdf"});
                try{startActivityForResult(pick,10);}catch(ActivityNotFoundException e){upload=null;cb.onReceiveValue(null);}
                return true;
            }
            public void onPermissionRequest(PermissionRequest req){
                if(!internal(req.getOrigin())||recording!=null||!Arrays.asList(req.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)){req.deny();return;}
                recording=req;
                if(checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)finishAudio(true);
                else requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO},11);
            }
            public void onPermissionRequestCanceled(PermissionRequest req){if(recording==req)recording=null;}
        });
        web.setDownloadListener((url,ua,cd,mime,size)->external(Uri.parse(url)));
        scheduleAlerts();
        web.loadUrl(SITE+("org.tollab.MESSAGES".equals(getIntent().getAction())?"/messages":"/"));
    }
    // بداية مسجّل الهاتف. لا نضيف جسراً عاماً إلى صفحات الويب.
    private android.media.MediaRecorder nativeRecorder;
    private java.io.File clip;
    private String ticket;
    private AlertDialog voiceDialog;
    private void askVoice(String token){
        if(ticket!=null)return;
        ticket=token;
        if(checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO},12);
        }else offerVoice();
    }
    private void offerVoice(){
        if(ticket==null||isFinishing())return;
        voiceDialog=new AlertDialog.Builder(this).setTitle("رسالة صوتية")
        .setMessage("سجّل مقطعًا حتى ثلاث دقائق، ثم راجعه قبل الإرسال.")
        .setPositiveButton("بدء التسجيل",(d,k)->beginVoice())
        .setNegativeButton("إلغاء",(d,k)->doneVoice(false,"cancel"))
        .setOnCancelListener(d->doneVoice(false,"cancel")).show();
    }
    private void beginVoice(){
        try{
            clip=java.io.File.createTempFile("voice-", ".m4a",getCacheDir());
            nativeRecorder=new android.media.MediaRecorder();
            nativeRecorder.setAudioSource(android.media.MediaRecorder.AudioSource.MIC);
            nativeRecorder.setOutputFormat(android.media.MediaRecorder.OutputFormat.MPEG_4);
            nativeRecorder.setAudioEncoder(android.media.MediaRecorder.AudioEncoder.AAC);
            nativeRecorder.setAudioSamplingRate(44100);
            nativeRecorder.setAudioEncodingBitRate(64000);
            nativeRecorder.setOutputFile(clip.getAbsolutePath());
            nativeRecorder.setMaxDuration(180000);
            nativeRecorder.setOnInfoListener((r,what,extra)->{
                if(what==android.media.MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED&&nativeRecorder==r)doneVoice(true,"");
            });
            nativeRecorder.setOnErrorListener((r,what,extra)->{if(r==nativeRecorder)doneVoice(false,"record");});
            nativeRecorder.prepare();nativeRecorder.start();
            android.widget.Chronometer timer=new android.widget.Chronometer(this);
            timer.setGravity(android.view.Gravity.CENTER);timer.setTextSize(30);timer.setPadding(16,40,16,24);timer.start();
            voiceDialog=new AlertDialog.Builder(this).setTitle("جارٍ التسجيل").setView(timer)
            .setPositiveButton("إنهاء ومراجعة",(d,k)->doneVoice(true,""))
            .setNegativeButton("حذف",(d,k)->doneVoice(false,"cancel"))
            .setOnCancelListener(d->doneVoice(false,"cancel")).show();
        }catch(Exception e){doneVoice(false,"record");}
    }
    private void doneVoice(boolean save,String reason){
        String id=ticket;ticket=null;
        if(voiceDialog!=null){voiceDialog.dismiss();voiceDialog=null;}
        if(nativeRecorder!=null){
            android.media.MediaRecorder r=nativeRecorder;nativeRecorder=null;
            try{r.stop();}catch(Exception e){save=false;reason="short";}
            r.release();
        }
        String data="";
        if(clip!=null){
            try{
                if(save&&clip.length()>0&&clip.length()<3000000)data=android.util.Base64.encodeToString(java.nio.file.Files.readAllBytes(clip.toPath()),android.util.Base64.NO_WRAP);
            }catch(Exception e){reason="record";}finally{clip.delete();clip=null;}
        }
        if(id!=null&&!isFinishing()&&web.getUrl()!=null&&internal(Uri.parse(web.getUrl()))){
            web.evaluateJavascript("if(location.origin==='"+SITE+"')window.dispatchEvent(new CustomEvent('tollab-voice',{detail:{id:'"+id+"',data:'"+data+"',error:'"+reason+"'}}))",null);
        }
    }
    // نهاية التسجيل. الحذف عند الإلغاء أو الخروج من التطبيق.
    private void finishAudio(boolean ok){
        if(recording==null)return;
        if(ok&&web.getUrl()!=null&&internal(Uri.parse(web.getUrl())))recording.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});else recording.deny();
        recording=null;
    }
    public void onRequestPermissionsResult(int code,String[] perms,int[] results){
        super.onRequestPermissionsResult(code,perms,results);
        if(code==13)Push.sync(this);
        if(code==12){if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED)offerVoice();else doneVoice(false,"permission");}
        if(code==11)finishAudio(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED);
    }
    protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code==10&&upload!=null){
            Uri u=result==RESULT_OK&&data!=null?data.getData():null;
            upload.onReceiveValue(u!=null&&"content".equals(u.getScheme())?new Uri[]{u}:null);
            upload=null;
        }
    }
    // نهاية اختيار الملفات
    // بداية متابعة الرسائل. لا ننقل نصوص الرسائل أو أسماء أصحابها إلى شاشة القفل.
    private static final int JOB=8035;
    private static final String CHANNEL="messages",PERMISSION="android.permission.POST_NOTIFICATIONS";
    private void scheduleAlerts(){
        NotificationManager manager=getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL,"رسائل الخاص والحلقات",NotificationManager.IMPORTANCE_DEFAULT));
        SharedPreferences prefs=getSharedPreferences(CHANNEL,MODE_PRIVATE);
        if(!prefs.contains("since"))prefs.edit().putLong("since",System.currentTimeMillis()).apply();
        if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(PERMISSION)!=PackageManager.PERMISSION_GRANTED&&!prefs.getBoolean("asked",false)){
            prefs.edit().putBoolean("asked",true).apply();
            requestPermissions(new String[]{PERMISSION},13);
        }
        JobScheduler scheduler=getSystemService(JobScheduler.class);
        if(scheduler.getPendingJob(JOB)==null)scheduler.schedule(new JobInfo.Builder(JOB,new ComponentName(this,Alerts.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setPeriodic(15*60*1000L).build());
    }
    public static final class Refresh extends Alerts {}
    public static class Alerts extends JobService {
        private static final Object lock=new Object();
        // فحص يومي لصفحة الإصدار الرسمية من دون إرسال بيانات الجلسة
        private void checkRelease(NotificationManager manager, SharedPreferences prefs){
            long now=System.currentTimeMillis();
            long checked=prefs.getLong("checked",0);
            if(now>=checked&&now-checked<86400000L)return;
            HttpsURLConnection c=null;
            try{
                c=(HttpsURLConnection)new URL(SITE+"/android-release.json").openConnection();
                c.setInstanceFollowRedirects(false);c.setConnectTimeout(5000);c.setReadTimeout(5000);
                if(c.getResponseCode()!=200)return;
                byte[] bytes=new byte[1024];int size=0;
                try(InputStream in=c.getInputStream()){
                    while(size<bytes.length){
                        int n=in.read(bytes,size,bytes.length-size);
                        if(n<0)break;
                        size+=n;
                    }
                }
                if(size==bytes.length)return;
                int code=new JSONObject(new String(bytes,0,size,"UTF-8")).getInt("code");
                if(code>Math.max(BuildConfig.VERSION_CODE,prefs.getInt("announced",0))){
                    manager.createNotificationChannel(new NotificationChannel("updates","تحديث التطبيق",NotificationManager.IMPORTANCE_DEFAULT));
                    PendingIntent open=PendingIntent.getActivity(this,72,new Intent(Intent.ACTION_VIEW,Uri.parse(SITE+"/download")),PendingIntent.FLAG_IMMUTABLE);
                    manager.notify(8037,new Notification.Builder(this,"updates").setSmallIcon(android.R.drawable.stat_sys_download_done)
                        .setContentTitle("تحديث مجتمع طلبة العلم").setContentText("يتوفر إصدار أحدث. اضغط لفتح صفحة التحميل.")
                        .setAutoCancel(true).setContentIntent(open).build());
                    prefs.edit().putInt("announced",code).apply();
                }
                prefs.edit().putLong("checked",now).apply();
            }catch(Exception ignored){/* نعيد المحاولة عند الفحص التالي */}
            finally{if(c!=null)c.disconnect();}
        }
        private volatile Thread current;
        public boolean onStartJob(JobParameters params){
            NotificationManager manager=getSystemService(NotificationManager.class);
            if(!manager.areNotificationsEnabled())return false;
            final String endpoint=SITE+"/api/hub/mobile";
            String cookie=CookieManager.getInstance().getCookie(endpoint);

            current=new Thread(()->{
                Thread job=Thread.currentThread();
                HttpsURLConnection conn=null;
                try{
                    if(params.getJobId()==JOB)checkRelease(manager,getSharedPreferences(CHANNEL,MODE_PRIVATE));
                    if(current!=job||cookie==null||!cookie.contains("sid="))return;
                    conn=(HttpsURLConnection)new URL(endpoint).openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);conn.setReadTimeout(18000);
                    conn.setUseCaches(false);conn.setRequestProperty("Cookie",cookie);
                    if(conn.getResponseCode()!=200)return;
                    StringBuilder body=new StringBuilder();
                    try(BufferedReader reader=new BufferedReader(new InputStreamReader(conn.getInputStream(),"UTF-8"))){
                        String line;
                        while((line=reader.readLine())!=null){body.append(line);if(body.length()>65536)return;}
                    }
                    JSONObject data=new JSONObject(body.toString());
                    SharedPreferences prefs=getSharedPreferences(CHANNEL,MODE_PRIVATE);
                    synchronized(lock){
                    String key="last-"+data.getInt("account");
                    long last=Math.max(prefs.getLong(key,prefs.getLong("since",System.currentTimeMillis())),data.optLong("seen",0));
                    JSONArray alerts=data.getJSONArray("alerts");
                    long next=last;
                    boolean dm=false,group=false;
                    for(int i=0;i<alerts.length();i++){
                        JSONObject alert=alerts.getJSONObject(i);
                        long at=alert.getLong("at");
                        if(at<=last)continue;
                        next=Math.max(next,at);
                        if("dm".equals(alert.getString("kind")))dm=true;
                        if("group".equals(alert.getString("kind")))group=true;
                    }
                    if(current!=job||!cookie.equals(CookieManager.getInstance().getCookie(endpoint)))return;
                    if(dm||group){
                        Intent open=new Intent(this,MainActivity.class).setAction("org.tollab.MESSAGES")
                          .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
                        PendingIntent action=PendingIntent.getActivity(this,71,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
                        manager.notify(JOB,new Notification.Builder(this,CHANNEL)
                          .setSmallIcon(android.R.drawable.stat_notify_chat).setContentTitle("مجتمع طلبة العلم")
                          .setContentText(dm&&group?"رسائل جديدة في الخاص والحلقات":dm?"لديك رسائل خاصة جديدة":"رسائل جديدة في الحلقات")
                          .setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(action).setAutoCancel(true).build());
                    }
                    prefs.edit().putLong(key,next).apply();
                    }
                }catch(Exception ignored){ /* المحاولة التالية لا تتجاوز آخر تنبيه ناجح */ }
                finally{
                    if(conn!=null)conn.disconnect();
                    new Handler(Looper.getMainLooper()).post(()->{if(current==job){current=null;jobFinished(params,false);}});
                }
            });
            current.start();
            return true;
        }
        public boolean onStopJob(JobParameters params){
            Thread job=current;current=null;if(job!=null)job.interrupt();return true;
        }
    }
    protected void onNewIntent(Intent i){
        super.onNewIntent(i);
        if("org.tollab.MESSAGES".equals(i.getAction()))web.loadUrl(SITE+"/messages");
    }
    // نهاية متابعة الرسائل
    public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
    protected void onPause(){if(nativeRecorder!=null)doneVoice(false,"cancel");CookieManager.getInstance().flush();web.onPause();super.onPause();}
    protected void onResume(){super.onResume();getSystemService(NotificationManager.class).cancel(JOB);web.onResume();Push.sync(this);}
    protected void onDestroy(){doneVoice(false,"cancel");finishAudio(false);if(upload!=null)upload.onReceiveValue(null);web.destroy();super.onDestroy();}
}
// نهاية التطبيق
