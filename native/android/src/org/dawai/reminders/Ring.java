package org.dawai.reminders;
import android.app.*;
import android.content.*;
import android.media.*;
import android.os.*;
public class Ring extends Service {
 MediaPlayer player;Handler handler=new Handler(Looper.getMainLooper());
 public IBinder onBind(Intent intent){return null;}
 public int onStartCommand(Intent i,int flags,int id){
  String lang=Alarm.prefs(this).getString("lang","ar");
  boolean ar=lang.equals("ar");
  NotificationManager nm=getSystemService(NotificationManager.class);
  NotificationChannel channel=new NotificationChannel("dose-reminders","Dawai",NotificationManager.IMPORTANCE_HIGH);
  channel.setSound(null,null);nm.createNotificationChannel(channel);
  String stop=ar?"إيقاف التنبيه":"Stop reminder";
  Notification n=new Notification.Builder(this,"dose-reminders").setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(ar?"حان وقت الدواء":"Medication reminder").setContentIntent(Alarm.home(this)).setCategory(Notification.CATEGORY_ALARM).setOngoing(true).addAction(0,stop,Alarm.signal(this,Alarm.STOP,0)).build();
  startForeground(176,n);handler.removeCallbacksAndMessages(null);release();
  try{
   int res=getResources().getIdentifier("voice_"+lang,"raw",getPackageName());if(res==0)res=getResources().getIdentifier("voice_ar","raw",getPackageName());
   AudioAttributes attr=new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
   player=MediaPlayer.create(this,res,attr,0);player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);player.setLooping(true);player.start();
  }catch(RuntimeException ignored){}
  handler.postDelayed(()->{release();stopForeground(STOP_FOREGROUND_DETACH);stopSelf();},60000);
  return START_NOT_STICKY;
 }
 void release(){if(player!=null){player.release();player=null;}}
 public void onDestroy(){handler.removeCallbacksAndMessages(null);release();super.onDestroy();}
}
