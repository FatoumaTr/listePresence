/* Réseau d'abord (les mises à jour arrivent tout de suite), copie locale si hors ligne.
   Les données Supabase ne sont jamais mises en cache. */
const CACHE='appel-presences-v2';
const FILES=['./','manifest.webmanifest','karnet-192.png','karnet-512.png','karnet-180.png','karnet-logo.png','https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>Promise.all(FILES.map(f=>c.add(f).catch(()=>{})))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('appel-presences-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||!(u.origin===location.origin||u.hostname==='cdn.jsdelivr.net'||u.hostname==='cdnjs.cloudflare.com'))return;
 const page=r.mode==='navigate';
 e.respondWith(fetch(page?new Request(r.url,{cache:'no-cache'}):r).then(res=>{
  if(res.ok||res.type==='opaque'){const copy=res.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(page?r.url.split(/[?#]/)[0]:r,copy)))}
  return res;
 }).catch(async()=>(await caches.match(r,{ignoreSearch:page}))||(page&&await caches.match('./'))||Response.error()));
});
