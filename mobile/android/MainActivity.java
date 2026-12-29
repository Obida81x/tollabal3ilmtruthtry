package org.tollabal3ilm.community;
import android.app.*;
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
    private static final String SITE="https://tollabal3ilmtruthtry-api-server.vercel.app";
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
        s.setUserAgentString(s.getUserAgentString()+" TollabMobile/3");
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebViewClient(new WebViewClient(){
            public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){
                if(!req.isForMainFrame())return false;
                Uri u=req.getUrl();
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
        web.loadUrl(SITE+"/");
    }
    private void finishAudio(boolean ok){
        if(recording==null)return;
        if(ok&&web.getUrl()!=null&&internal(Uri.parse(web.getUrl())))recording.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});else recording.deny();
        recording=null;
    }
    public void onRequestPermissionsResult(int code,String[] perms,int[] results){
        super.onRequestPermissionsResult(code,perms,results);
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
    public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
    protected void onPause(){CookieManager.getInstance().flush();web.onPause();super.onPause();}
    protected void onResume(){super.onResume();web.onResume();}
    protected void onDestroy(){finishAudio(false);if(upload!=null)upload.onReceiveValue(null);web.destroy();super.onDestroy();}
}
// نهاية التطبيق
