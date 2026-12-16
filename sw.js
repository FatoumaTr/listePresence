/* Réseau d'abord (les mises à jour arrivent tout de suite), copie locale si hors ligne ou réseau très lent.
   Les données Supabase ne sont jamais mises en cache. */
const CACHE='karnet-v4';
const FILES=['./','manifest.webmanifest','karnet-192.png','karnet-512.png','karnet-180.png','karnet-logo.png','https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>Promise.all(FILES.map(f=>c.add(f).catch(()=>{})))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>(x.startsWith('appel-presences-')||x.startsWith('karnet-'))&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||!(u.origin===location.origin||u.hostname==='cdn.jsdelivr.net'||u.hostname==='cdnjs.cloudflare.com'))return;
 const page=r.mode==='navigate';
 let saved;
 const net=fetch(page?new Request(r.url,{cache:'no-cache'}):r).then(res=>{
  if(res.ok||res.type==='opaque'){const copy=res.clone();saved=caches.open(CACHE).then(c=>c.put(page?r.url.split(/[?#]/)[0]:r,copy))}
  return res;
 });
 e.waitUntil(net.then(()=>saved).catch(()=>{}));
 e.respondWith((async()=>{
  const kept=(await caches.match(r,{ignoreSearch:page}))||(page&&await caches.match('./'));
  if(!kept)return net.catch(()=>Response.error());
  /* réseau faible : après 3 s, on ouvre la copie locale */
  return Promise.race([net.catch(()=>kept),new Promise(ok=>setTimeout(()=>ok(kept),3000))]);
 })());
});

/* ===== Rappels de cours (notifications push, même appli fermée) ===== */
self.addEventListener('push',e=>{
 let d={};try{d=e.data?e.data.json():{}}catch(_){}
 e.waitUntil(self.registration.showNotification(d.title||'Karnet',{
  body:d.body||'',icon:'karnet-192.png',badge:'karnet-192.png',tag:d.tag||'karnet',data:{url:d.url||'./'}}));
});
self.addEventListener('notificationclick',e=>{
 e.notification.close();
 const url=(e.notification.data&&e.notification.data.url)||'./';
 e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{
  const c=L.find(x=>x.url.startsWith(self.registration.scope));
  if(c){c.postMessage({go:url});return c.focus()}
  return self.clients.openWindow(url);
 }));
});
