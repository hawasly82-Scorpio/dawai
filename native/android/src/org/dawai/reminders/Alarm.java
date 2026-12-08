package org.dawai.reminders;
import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.Build;
import org.json.*;
import java.util.*;

public class Alarm extends BroadcastReceiver {
 static final String FIRE="org.dawai.DOSE", STOP="org.dawai.STOP", AGAIN="org.dawai.REPEAT";
 static SharedPreferences prefs(Context c){return c.getSharedPreferences("lock-alerts",0);}
 static AlarmManager manager(Context c){return c.getSystemService(AlarmManager.class);}
 static boolean allowed(Context c){return Build.VERSION.SDK_INT<31||manager(c).canScheduleExactAlarms();}
 static PendingIntent signal(Context c,String action,long time){
  Intent i=new Intent(c,Alarm.class).setAction(action).setData(Uri.parse("dawai:alarm/"+time)).putExtra("at",time);
  return PendingIntent.getBroadcast(c,0,i,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
 }
 static PendingIntent home(Context c){return PendingIntent.getActivity(c,0,new Intent(c,Home.class),PendingIntent.FLAG_IMMUTABLE);}
 static void schedule(Context c,String kind,long t){manager(c).setAlarmClock(new AlarmManager.AlarmClockInfo(t,home(c)),signal(c,kind,t));}
 static Set<String> times(Context c){return new HashSet<>(prefs(c).getStringSet("plan",Collections.emptySet()));}
 static void sync(Context c,JSONArray rows,String lang)throws Exception{
  Set<String> old=times(c),next=new HashSet<>();long now=System.currentTimeMillis();
  for(int n=0;n<rows.length();n++){long t=rows.getLong(n);if(t>now)next.add(Long.toString(t));}
  if(!next.isEmpty()&&!allowed(c))throw new Exception("permission");
  for(String t:next)schedule(c,FIRE,Long.parseLong(t));
  prefs(c).edit().putStringSet("plan",next).putString("lang",lang).commit();
  for(String t:old)if(!next.contains(t))manager(c).cancel(signal(c,FIRE,Long.parseLong(t)));
 }
 static void stop(Context c){
  long repeat=prefs(c).getLong("repeat",0);prefs(c).edit().remove("repeat").remove("ringing").commit();
  if(repeat!=0)manager(c).cancel(signal(c,AGAIN,repeat));
  c.stopService(new Intent(c,Ring.class));
  c.getSystemService(NotificationManager.class).cancel(176);
 }
 public void onReceive(Context c,Intent i){
  long now=System.currentTimeMillis(),at=i.getLongExtra("at",0);String a=i.getAction();
  if(STOP.equals(a)){stop(c);return;}
  if(!allowed(c))return;
  Set<String> plan=times(c);
  if(FIRE.equals(a)){
   if(!plan.remove(Long.toString(at)))return;
   Set<String> ringing=new HashSet<>(prefs(c).getStringSet("ringing",Collections.emptySet()));ringing.add(Long.toString(at));
   prefs(c).edit().putStringSet("plan",plan).putStringSet("ringing",ringing).commit();
  }else if(AGAIN.equals(a)){if(at!=prefs(c).getLong("repeat",0))return;}
  else{
   for(String t:plan)if(Long.parseLong(t)>now)schedule(c,FIRE,Long.parseLong(t));
   long r=prefs(c).getLong("repeat",0);if(r!=0){long next=Math.max(now+2000,r);prefs(c).edit().putLong("repeat",next).commit();schedule(c,AGAIN,next);}return;
  }
  long last=prefs(c).getLong("repeat",0);if(last!=0)manager(c).cancel(signal(c,AGAIN,last));
  long next=now+300000;prefs(c).edit().putLong("repeat",next).commit();schedule(c,AGAIN,next);
  c.startForegroundService(new Intent(c,Ring.class));
 }
}
