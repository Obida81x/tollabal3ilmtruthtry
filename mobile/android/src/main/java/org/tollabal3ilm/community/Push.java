package org.tollabal3ilm.community;

import android.app.*;
import android.app.job.*;
import android.content.*;
import android.webkit.CookieManager;
import com.google.firebase.messaging.*;
import java.net.URL;
import java.io.OutputStream;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

// بداية المزامنة. لا نثق بمحتوى التنبيه ولا نفتح روابط منه.
public final class Push extends FirebaseMessagingService {
    private static final String URL_PATH=MainActivity.SITE+"/api/hub/push";
    public void onMessageReceived(RemoteMessage message){
        if("refresh".equals(message.getData().get("event"))) wake(this);
    }
    static void wake(Context ctx){
        ctx.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(8036,
            new ComponentName(ctx,MainActivity.Refresh.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setOverrideDeadline(1000).build());
    }
    private static String registeredCookie;
    private static long registeredAt;
    public void onNewToken(String token){registeredCookie=null;sync(this);}
    static void sync(Context ctx){
        if(com.google.firebase.FirebaseApp.getApps(ctx).isEmpty())return;
        if(!ctx.getSystemService(NotificationManager.class).areNotificationsEnabled())return;
        String cookie=CookieManager.getInstance().getCookie(URL_PATH);
        if(cookie==null||!cookie.contains("sid="))return;
        FirebaseMessaging.getInstance().getToken().addOnSuccessListener(token->{
            new Thread(()->register(cookie,token)).start();
        });
    }
    private static synchronized void register(String cookie,String token){
        if(cookie.equals(registeredCookie)&&android.os.SystemClock.elapsedRealtime()-registeredAt<3600000L)return;
        HttpsURLConnection c=null;
        try{
            if(!cookie.equals(CookieManager.getInstance().getCookie(URL_PATH)))return;
            c=(HttpsURLConnection)new URL(URL_PATH).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(8000);c.setReadTimeout(10000);
            c.setRequestMethod("POST");c.setDoOutput(true);
            c.setRequestProperty("Cookie",cookie);
            c.setRequestProperty("Content-Type","application/json");
            try(OutputStream out=c.getOutputStream()){
                out.write(new JSONObject().put("token",token).toString().getBytes("UTF-8"));
            }
            if(c.getResponseCode()==204){
                registeredCookie=cookie;
                registeredAt=android.os.SystemClock.elapsedRealtime();
            }
        }catch(Exception ignored){/* إعادة التسجيل عند استئناف التطبيق */}
        finally{if(c!=null)c.disconnect();}
    }
}
// نهاية المزامنة
