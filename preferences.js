// Only bundled interface strings are translated. Records and stored field values stay in their original language.
const languages={ar:'العربية',en:'English',fr:'Français',tr:'Türkçe',de:'Deutsch',es:'Español'};
const deviceStore={
 read(key,fallback){try{return JSON.parse(localStorage.getItem('dawai:'+key))??fallback}catch{return fallback}},
 write(key,value){localStorage.setItem('dawai:'+key,JSON.stringify(value))}
};
let uiLang='ar',languagePack={labels:{}},languageKeys=[],audioContext,decodedVoice,playing;
const spoken=()=>deviceStore.read('spoken',false);
const languageDialog=document.createElement('dialog'),voiceDialog=document.createElement('dialog');
languageDialog.id='languages';voiceDialog.id='voice-alert';
document.body.append(languageDialog,voiceDialog);
let pending=deviceStore.read('ring',{}),testStart=0,burst='',lastScan=0;
function tr(s){
 if(uiLang==='ar'||!s)return s;
 const clean=s.trim(),dict=languagePack.labels;
 if(Object.hasOwn(dict,clean))return s.replace(clean,()=>dict[clean]);
 // Dynamic counts, times and UI prefixes are composed with punctuation or digits.
 return s.replace(/[\u0621-\u06ff][\u0600-\u06ff\sA-Za-z0-9«»()؟.!…ـ/+-]*/gu,part=>{
  const v=part.trim();if(Object.hasOwn(dict,v))return part.replace(v,()=>dict[v]);
  for(const key of languageKeys){
   if(v.startsWith(key)&&(!v[key.length]||/[\s:،.·!؟)\d]/u.test(v[key.length])))return part.replace(key,()=>dict[key]);
  }
  return part;
 });
}
function displayLanguage(node){
 if(uiLang==='ar'||!node)return;
 if(node.nodeType===3){
  const el=node.parentElement;if(!el||el.closest('script,style,textarea,input,[data-original],#languages,svg,small[lang=en]'))return;
  const text=node.nodeValue;if(!/[\u0621-\u06ff]/u.test(text))return;
  if(el.tagName==='OPTION'&&!el.hasAttribute('value'))el.value=el.textContent;
  const val=tr(text);if(val!==text)node.nodeValue=val;
 }else if(node.nodeType===1){
  if(node.matches('script,style,textarea,svg,[data-original],#languages,#language-switch'))return;
  for(const a of ['placeholder','title','aria-label']){
   if(node.hasAttribute(a)){const original=node.getAttribute(a),v=tr(original);if(v!==original)node.setAttribute(a,v)}
  }
  for(const child of node.childNodes)displayLanguage(child);
 }
}
async function loadPack(code){
 if(!Object.hasOwn(languages,code))throw Error('Unknown language');
 const key='pack175-'+code;
 let pack=deviceStore.read(key,null);
 if(!pack){
  const resp=await fetch('./lang-'+code+'.json');if(!resp.ok)throw Error('download');
  pack=await resp.json();if(!pack.labels||typeof pack.voice!=='string'||!pack.voice.startsWith('data:audio/mpeg;base64,'))throw Error('pack');
  if(code!=='ar'&&code!=='en')deviceStore.write(key,pack);
 }
 return pack;
}
function setLocale(code,pack){
 uiLang=code;languagePack=pack;decodedVoice=null;languageKeys=Object.keys(pack.labels).sort((a,b)=>b.length-a.length);
 document.documentElement.lang=code;document.documentElement.dir=code==='ar'?'rtl':'ltr';
}
function languageMenu(){
 languageDialog.replaceChildren();
 const h=document.createElement('h2');h.textContent=tr('اللغة')+' / Language';languageDialog.append(h);
 for(const [code,name] of Object.entries(languages)){
  const b=document.createElement('button');b.type='button';b.lang=code;b.textContent=(code===uiLang?'✓ ':'')+name+(!['ar','en'].includes(code)&&!deviceStore.read('pack175-'+code,null)?' ↓':'');
  b.onclick=async()=>{if(code===uiLang){languageDialog.close();return}b.disabled=true;try{await loadPack(code);deviceStore.write('locale',code);location.reload()}catch{b.disabled=false;let info=languageDialog.querySelector('p');if(!info){info=document.createElement('p');info.setAttribute('role','status');languageDialog.append(info)}info.textContent=tr('تعذّر تنزيل اللغة. تحقق من الإنترنت وحاول مجدداً.')}};languageDialog.append(b);
 }
 const x=document.createElement('button');x.textContent=tr('إغلاق');x.onclick=()=>languageDialog.close();languageDialog.append(x);languageDialog.showModal();
}
async function unlock(){
 audioContext??=new (window.AudioContext||window.webkitAudioContext)();
 await audioContext.resume();
}
function silence(){if(playing){try{playing.stop()}catch{}playing=null}}
let playId=0;
async function sound(ms){
 const id=++playId;silence();
 if(!audioContext||audioContext.state!=='running')throw Error('locked');
 const start=Date.now();
 if(!decodedVoice){const bytes=Uint8Array.from(atob(languagePack.voice.split(',')[1]),c=>c.charCodeAt(0));decodedVoice=await audioContext.decodeAudioData(bytes.buffer)}
 if(id!==playId||document.hidden)return;
 const left=ms-(Date.now()-start);if(left<=0)return;
 const s=audioContext.createBufferSource();s.buffer=decodedVoice;s.loop=true;s.connect(audioContext.destination);playing=s;s.start();s.stop(audioContext.currentTime+left/1000);
}
function cancelSound(){++playId;silence();burst=''}
function saveRing(){deviceStore.write('ring',pending)}
function stopReminder(){
 for(const p of Object.values(pending))if(!p.muted)p.muted=true;
 saveRing();testStart=0;cancelSound();voiceDialog.close();
}
voiceDialog.oncancel=e=>{e.preventDefault();stopReminder()};
function reminderPanel(){
 if(voiceDialog.open)return;
 voiceDialog.innerHTML='<h2>'+tr('حان وقت الدواء')+'</h2><p>'+tr('إيقاف الصوت لا يسجل تناول الجرعة.')+'</p><button class="primary" id="stop-voice">'+tr('إيقاف التنبيه')+'</button><button id="unlock-voice" hidden>'+tr('اضغط لتشغيل الصوت')+'</button>';
 voiceDialog.querySelector('#stop-voice').onclick=stopReminder;
 voiceDialog.querySelector('#unlock-voice').onclick=async()=>{await unlock();deviceStore.write('spoken',true);burst='';voiceTick()};
 voiceDialog.showModal();
}
function scanDue(now){
 const d=today(),rows=D.doses(data.plan,D.add(d,-1),d),keep=new Set();
 for(const r of rows){
  const at=D.alertAt(r,data.plan.events[r.key],data.role,data.plan);
  if(!Number.isFinite(at)||at>now)continue;
  const key=r.key+'@'+at;keep.add(key);
  if(!pending[key]&&now-at<90000)pending[key]={at:now,muted:false};
 }
 for(const k of Object.keys(pending))if(!keep.has(k)){const pos=k.lastIndexOf('@'),r=!pending[k].muted&&getRow(k.slice(0,pos));if(!r||D.alertAt(r,data.plan.events[r.key],data.role,data.plan)!==Number(k.slice(pos+1)))delete pending[k]};
}
function voiceTick(force=false){
 if(!ready||document.hidden)return;
 if(lockActive&&!testStart){if(voiceDialog.open)voiceDialog.close();if(burst)cancelSound();return}
 const now=Date.now();
 if(!data.demo&&(force||now-lastScan>=4000)){
  const before=JSON.stringify(pending);scanDue(now);lastScan=now;if(JSON.stringify(pending)!==before)saveRing();
 }
 const starts=Object.values(data.demo?{}:pending).filter(p=>!p.muted).map(p=>p.at);
 if(testStart)starts.push(testStart);
 if(!starts.length){if(voiceDialog.open)voiceDialog.close();if(burst)cancelSound();return}
 reminderPanel();
 const active=starts.map(at=>now-(now-at)%300000).filter(t=>now-t<60000);
 if(!active.length){if(burst)cancelSound();return}
 const t=Math.max(...active),key=String(t);
 if(burst===key)return;
 burst=key;navigator.vibrate?.([180,100,180]);
 const retry=voiceDialog.querySelector('#unlock-voice');
 if(!spoken()&&!testStart){retry.hidden=false;return}
 retry.hidden=true;sound(60000-(now-t)).catch(()=>{retry.hidden=false});
}
async function previewVoice(){
 await unlock();deviceStore.write('spoken',true);testStart=Date.now();cancelSound();render();voiceTick(true);
}
async function initPreferences(){
 const code=deviceStore.read('locale','ar');
 try{setLocale(code,await loadPack(code))}catch{setLocale('ar',await loadPack('ar'))}
 const button=document.createElement('button');button.id='language-switch';button.textContent='العربية / English';button.onclick=languageMenu;
 document.querySelector('header>div').append(button);
 const originalConfirm=window.confirm.bind(window),originalPrompt=window.prompt.bind(window);
 window.confirm=s=>originalConfirm(tr(s));window.prompt=(s,v)=>originalPrompt(s==='DawaiDeviceAlarm'?s:tr(s),v);
 new MutationObserver(list=>{for(const r of list){if(r.type==='characterData')displayLanguage(r.target);else for(const n of r.addedNodes)displayLanguage(n)}}).observe(document.body,{subtree:true,childList:true,characterData:true});
 displayLanguage(document.body);
 document.addEventListener('pointerdown',()=>{if(spoken())unlock().catch(()=>{})},{capture:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelSound();else voiceTick(true)});
 setInterval(voiceTick,1000);
}
