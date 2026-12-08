package org.dawai.reminders;
import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.provider.*;
import android.webkit.*;
import android.view.*;
import org.json.*;
import java.util.*;

public class Home extends Activity {
 WebView page; ValueCallback<Uri[]> selected; Uri photo;
 static final String SITE="https://hawasly82-scorpio.github.io/dawai/";
 boolean trusted(String url){return url!=null&&(url.equals(SITE)||url.startsWith(SITE+"index.html?")||url.equals(SITE+"index.html"));}
 public void onCreate(Bundle b){super.onCreate(b);page=new WebView(this);setContentView(page);
  if(Build.VERSION.SDK_INT>=35)page.setOnApplyWindowInsetsListener((v,in)->{android.graphics.Insets bars=in.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return in;});
  page.getSettings().setJavaScriptEnabled(true);page.getSettings().setDomStorageEnabled(true);page.getSettings().setAllowFileAccess(false);
  page.getSettings().setUserAgentString(page.getSettings().getUserAgentString()+" DawaiAlarmAndroid/1");
  page.setWebViewClient(new WebViewClient(){public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){if(!req.isForMainFrame())return false;String url=req.getUrl().toString();if(trusted(url))return false;if("https".equals(req.getUrl().getScheme()))startActivity(new Intent(Intent.ACTION_VIEW,req.getUrl()));return true;}});
  page.setWebChromeClient(new WebChromeClient(){
   public boolean onJsPrompt(WebView w,String url,String message,String value,JsPromptResult result){
    if(!"DawaiDeviceAlarm".equals(message)||!trusted(url)||!trusted(w.getUrl()))return super.onJsPrompt(w,url,message,value,result);
    try{result.confirm(device(new JSONObject(value)));}catch(Exception e){result.confirm("error");}return true;
   }
   public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams params){
    if(selected!=null)selected.onReceiveValue(null);selected=cb;
    Intent pick=params.createIntent();boolean image=false;for(String type:params.getAcceptTypes())if(type.startsWith("image/"))image=true;
    try{if(image){photo=Uri.parse("content://org.dawai.reminders.photo/capture");Intent camera=new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT,photo).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
      if(params.isCaptureEnabled()){startActivityForResult(camera,77);return true;}
      pick=Intent.createChooser(pick,null).putExtra(Intent.EXTRA_INITIAL_INTENTS,new Intent[]{camera});}
     startActivityForResult(pick,77);
    }catch(ActivityNotFoundException ex){try{startActivityForResult(params.createIntent(),77);}catch(Exception err){selected.onReceiveValue(null);selected=null;}}return true;
   }
  });page.loadUrl(SITE+"index.html?v=1.7.6");
 }
 protected void onActivityResult(int r,int status,Intent intent){super.onActivityResult(r,status,intent);if(r==77&&selected!=null){Uri[] uris=WebChromeClient.FileChooserParams.parseResult(status,intent);if(status==RESULT_OK&&uris==null&&photo!=null)uris=new Uri[]{photo};selected.onReceiveValue(uris);selected=null;photo=null;}}
 String device(JSONObject request)throws Exception{
  String op=request.getString("op");boolean notify=getSystemService(NotificationManager.class).areNotificationsEnabled();
  if(op.equals("enable")){if(!notify&&Build.VERSION.SDK_INT>=33){requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},8);return "notification";}
   if(!Alarm.allowed(this)){startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));return "exact";}}
  if(op.equals("stop")){Alarm.stop(this);getSystemService(NotificationManager.class).cancel(176);return "ok";}
  if(op.equals("disable")){Alarm.sync(this,new JSONArray(),"ar");Alarm.stop(this);getSystemService(NotificationManager.class).cancel(176);return "ok";}
  if(op.equals("clock")){Calendar c=Calendar.getInstance();c.setTimeInMillis(request.getLong("at"));startActivity(new Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR,c.get(Calendar.HOUR_OF_DAY)).putExtra(AlarmClock.EXTRA_MINUTES,c.get(Calendar.MINUTE)).putExtra(AlarmClock.EXTRA_MESSAGE,"دوائي · Dawai"));return "ok";}
  if(!notify)return "notification";if(!Alarm.allowed(this))return "exact";
  if(op.equals("sync")){
   Alarm.sync(this,request.getJSONArray("times"),request.optString("lang","ar"));
   Set<String> ringing=new HashSet<>(Alarm.prefs(this).getStringSet("ringing",Collections.emptySet()));
   if(!ringing.isEmpty()){Set<String> open=new HashSet<>();JSONArray active=request.getJSONArray("active");for(int n=0;n<active.length();n++)open.add(Long.toString(active.getLong(n)));ringing.retainAll(open);if(ringing.isEmpty())Alarm.stop(this);else Alarm.prefs(this).edit().putStringSet("ringing",ringing).commit();}
  }return "ok";
 }
 protected void onResume(){super.onResume();if(page!=null)page.evaluateJavascript("window.refreshDeviceAlarms?.()",null);}
 public void onBackPressed(){if(page.canGoBack())page.goBack();else super.onBackPressed();}
}
