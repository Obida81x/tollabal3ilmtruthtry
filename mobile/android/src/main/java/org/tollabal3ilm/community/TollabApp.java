package org.tollabal3ilm.community;
import android.app.Application;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import org.json.JSONObject;
import java.io.InputStream;
import java.util.Scanner;

// بداية التهيئة عند بناء الحزمة دون إرسال ملف الإعداد إلى خادم البناء
public final class TollabApp extends Application {
    @Override public void onCreate(){
        super.onCreate();
        if(!FirebaseApp.getApps(this).isEmpty())return;
        try(InputStream stream=getAssets().open("tollab-firebase.json");
            Scanner scanner=new Scanner(stream,"UTF-8").useDelimiter("\\A")){
            JSONObject config=new JSONObject(scanner.next());
            if(!getPackageName().equals(config.getString("package")))return;
            FirebaseApp.initializeApp(this,new FirebaseOptions.Builder()
                .setApplicationId(config.getString("app"))
                .setApiKey(config.getString("key"))
                .setGcmSenderId(config.getString("sender"))
                .setProjectId(config.getString("project")).build());
        }catch(Exception unavailable){
            android.util.Log.w("Tollab","Firebase unavailable, using periodic checks");
        }
    }
}
// نهاية التهيئة
