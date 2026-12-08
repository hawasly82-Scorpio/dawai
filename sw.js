const base=new URL(self.registration.scope);
const prefix='dawai-pages-'+base.pathname+':';
const shell=prefix+'v176';
const assets=['./','icon.png','apple-touch-icon.png','manifest.webmanifest','mobile.css','calendar.js','base-v16.html','lang-en.json','lang-ar.json','preferences.js','lock-alarms.js','senior.css','app-v17.txt'].map(path=>new URL(path,base).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(shell);
 await cache.addAll(assets.map(url=>new Request(url,{cache:'reload',redirect:'error'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==shell)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==base.origin)return;
 const navigation=req.mode==='navigate'&&(url.pathname===base.pathname||url.pathname===new URL('index.html',base).pathname);
 if(!navigation&&!assets.includes(url.href))return;
 event.respondWith((async()=>{
  const cached=await(await caches.open(shell)).match(navigation?base.href:url.href);
  return cached||fetch(req);
 })());
});
