const lockPlatform=navigator.userAgent.includes('DawaiAlarmAndroid/1')?'android':window.webkit?.messageHandlers?.dawaiAlarm?'ios':'';
let lockSignature='',lockEnd=0,lockStatus='',lockActive=false,lockWork=Promise.resolve();
function lockText(ar,en){return uiLang==='ar'?ar:en}
function lockCall(op,extra={}){
 const args={op,lang:uiLang,...extra};
 return lockPlatform==='android'?Promise.resolve(window.prompt('DawaiDeviceAlarm',JSON.stringify(args))):window.webkit.messageHandlers.dawaiAlarm.postMessage(args);
}
function lockRows(now){
 const day=D.day(now,data.plan.zone);
 return D.doses(data.plan,D.add(day,-1),D.add(day,35)).map(r=>D.alertAt(r,data.plan.events[r.key],data.role,data.plan)).filter(Number.isFinite);
}
function lockSection(){
 const wanted=deviceStore.read('lock-enabled',false);
 if(!lockPlatform)return '<section class="card"><h2>'+lockText('منبّه شاشة القفل','Lock screen alarm')+'</h2><p>'+lockText('على أندرويد، ثبّت نسخة المنبّه وافتحها لإعداد المواعيد. يحتفظ كل تطبيق ببياناته على حدة.','On Android, install the alarm edition and set up your medicines there. Each app has its own local records.')+'</p><a class="calendar-download" href="./Dawai-Android-1.7.6.apk">'+lockText('تنزيل تطبيق أندرويد','Download Android app')+'</a></section>';
 return '<section class="card"><h2>'+lockText('منبّه شاشة القفل','Lock screen alarm')+'</h2><div class="actions">'+btn(lockText('نبّهني والهاتف مقفل','Enable lock screen alarms'),'lockOn','primary')+(wanted?btn(lockText('تعطيل منبّهات دوائي','Disable Dawai alarms'),'lockOff'):'')+(lockPlatform==='android'&&wanted?btn(lockText('إيقاف الرنين الحالي','Stop current alarm'),'lockStop'):'')+'</div><p id="lockStatus" role="status">'+esc(lockStatus)+'</p>'+(lockPlatform==='android'?btn(lockText('نسخ وقت الجرعة التالية إلى الساعة','Copy next dose time to Clock'),'copyClock'):'')+'</section>';
}
function setLockStatus(s){lockStatus=s;const p=document.getElementById('lockStatus');if(p)p.textContent=s}
function lockMessage(code){
 if(code==='exact')return lockText('اسمح بالمنبّهات والتذكيرات من إعدادات أندرويد ثم ارجع إلى دوائي.','Allow alarms and reminders in Android settings, then return to Dawai.');
 if(code==='notification')return lockText('اسمح بإشعارات دوائي ثم اضغط زر التفعيل مجدداً.','Allow Dawai notifications, then tap Enable again.');
 return lockText('تعذّرت جدولة المنبّهات. راجع أذونات التطبيق ثم أعد المحاولة.','Could not schedule alarms. Check app permissions and try again.');
}
async function reconcileLock(){
 if(!lockPlatform||!ready||!deviceStore.read('lock-enabled',false)||data.demo)return;
 const now=Date.now(),rows=lockRows(now),cap=lockPlatform==='ios'?24:128;
 const times=Array.from(new Set(rows.filter(v=>v>now))).sort((a,b)=>a-b).slice(0,cap);
 const active=rows.filter(v=>v<=now);const sig=JSON.stringify([times,active,uiLang]);
 const status=await lockCall('status');
 if(status!=='ok'){lockActive=false;lockSignature='';setLockStatus(lockMessage(status));return}
 if(sig!==lockSignature){
  const res=await lockCall('sync',{times,active});if(res!=='ok'){lockActive=false;lockSignature='';setLockStatus(lockMessage(res));return}
  lockSignature=sig;
 }
 lockActive=true;lockEnd=times.at(-1);
 setLockStatus(lockEnd?lockText('مجدول حتى ','Scheduled through ')+fmt(lockEnd,{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})+lockText('. افتح التطبيق قبل هذا الموعد لتجديد الجدول.','. Reopen before then to extend the schedule.'):lockText('المنبّه مفعّل. أضف موعداً مستقبلياً.','Alarms enabled. Add a future dose.'));
}
window.refreshDeviceAlarms=()=>{lockWork=lockWork.then(reconcileLock).catch(()=>{lockActive=false;lockSignature='';setLockStatus(lockMessage('error'))});return lockWork};
async function lockAction(a){
 if(a==='copyClock'){
  const t=lockRows(Date.now()).filter(v=>v>Date.now()).sort((a,b)=>a-b)[0];
  if(!t)return toast(lockText('لا توجد جرعة قادمة','No upcoming dose'));
  if(!confirm(lockText('سيُنسخ وقت الساعة فقط إلى منبّه مستقل. راجع اليوم والتكرار في تطبيق الساعة.','Copy the time to a separate Clock alarm? Review its day and repeat settings in Clock.')))return;
  if(await lockCall('clock',{at:t})!=='ok')toast(lockMessage('error'));return;
 }
 if(a==='lockStop'){await lockCall('stop');return}
 if(a==='lockOff'){await lockWork;if(await lockCall('disable')!=='ok')return toast(lockMessage('error'));deviceStore.write('lock-enabled',false);lockActive=false;lockSignature='';setLockStatus('');return render()}
 if(data.demo)return toast(lockText('أنه المثال أولاً','Exit the demo first'));
 deviceStore.write('lock-enabled',true);lockSignature='';const status=await lockCall('enable');if(status==='ok')await window.refreshDeviceAlarms();else setLockStatus(lockMessage(status));render();
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){lockSignature='';window.refreshDeviceAlarms()}});
