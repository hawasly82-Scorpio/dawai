/* Export confirmed future reminder times, using the same dose engine as the daily view. */
function calendarStamp(ms) {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}
function calendarEvents(plan, now) {
  const first = Dose.day(now, plan.zone);
  const last = Dose.add(first, 6);
  return Dose.doses(plan, Dose.add(first, -1), last).map(row => ({
    at: Dose.alertAt(row, plan.events[row.key], 'patient', plan),
    key: row.key
  })).filter(row => Number.isFinite(row.at) && row.at > now && Dose.day(row.at, plan.zone) <= last);
}
function calendarFile(rows, now) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dawai//Reminders//AR', 'CALSCALE:GREGORIAN'];
  for (const row of rows) {
    const uid = encodeURIComponent(row.key).replace(/%/g, '_');
    lines.push('BEGIN:VEVENT','UID:'+uid+'@dawai.local','DTSTAMP:'+calendarStamp(now),
      'DTSTART:'+calendarStamp(row.at),'DURATION:PT1M','SUMMARY:تذكير دوائي','TRANSP:TRANSPARENT',
      'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:تذكير دوائي','TRIGGER:PT0S','END:VALARM','END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  // RFC 5545 uses CRLF and a 75-octet line limit. UID is ASCII after encoding.
  return lines.map(s => {
    if (!s.startsWith('UID:')) return s;
    const pieces = [s.slice(0,75)];
    for(let i=75;i<s.length;i+=74) pieces.push(' '+s.slice(i,i+74));
    return pieces.join('\r\n');
  }).join('\r\n')+'\r\n';
}
let calendarObjectUrl = '';
function prepareCalendar(testOnly) {
  const now=Date.now();
  const rows=testOnly ? [{at:now+120000,key:'test-'+now}] : calendarEvents(data.plan,now);
  if (!rows.length) {toast('لا توجد جرعات قادمة خلال الأيام السبعة. أضف موعداً أولاً.');return;}
  const file=new File([calendarFile(rows,now)],testOnly?'Dawai-test.ics':'Dawai-reminders.ics',{type:'text/calendar'});
  if (calendarObjectUrl) URL.revokeObjectURL(calendarObjectUrl);
  calendarObjectUrl=URL.createObjectURL(file);
  const share=typeof navigator.canShare==='function' && navigator.canShare({files:[file]});
  const details=testOnly?'موعد تجريبي بعد دقيقتين.':('يحتوي الملف على '+rows.length.toLocaleString('ar')+' موعداً حتى '+fmt(Dose.instant(Dose.add(today(),6),'12:00',data.plan.zone),{month:'long',day:'numeric'})+'.');
  modal('إضافة المواعيد إلى التقويم','<p>'+details+'</p><p>افتح الملف في التقويم ووافق على إضافة مواعيده، ثم فعّل إشعارات التقويم. إذا لم يظهر خيار الإضافة على الآيفون، يمكنك فتح الملف كمرفق في تطبيق بريد Apple (Mail) واستيراده من هناك. يظهر التذكير بعنوان «تذكير دوائي».</p><div class="actions">'+(share?'<button type="button" class="primary" id="share-calendar">مشاركة ملف التقويم</button>':'')+'<a class="calendar-download" id="save-calendar">تنزيل ملف المواعيد</a></div>');
  const link=document.getElementById('save-calendar');link.href=calendarObjectUrl;link.download=file.name;
  if (share) document.getElementById('share-calendar').onclick=async()=>{
    try {await navigator.share({files:[file]});} catch(e) {if(e.name!=='AbortError')toast('يمكنك استخدام زر تنزيل ملف المواعيد.');}
  };
}
