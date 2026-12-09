'use strict';
const CACHE='weave-fit-app-v10';
const ROOT=new URL('./',self.location.href);
const CORE=['./','index.html','homepage/app-shell.css','homepage/app-shell.js','homepage/home.css','homepage/home.js','homepage/billing.css','homepage/billing.js','homepage/local-store.js','homepage/store.js','homepage/cloud-account-ui.js','manifest.webmanifest','outfit-independent/public/icon.svg','outfit-independent/public/style-guide.js','outfit-independent/public/outfit-plan.js','outfit-independent/public/garment-rules.js','outfit-independent/public/shopping.js','outfit-independent/public/look-reference.js','outfit-independent/public/shopping-catalog-data.js','outfit-independent/public/shopping-catalog.js'];
CORE.push('outfit-independent/public/wardrobe-categories.js');
CORE.push('homepage/atelier.css');
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE.map(p=>new URL(p,ROOT).href))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('weave-fit-app-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==ROOT.origin||!url.pathname.startsWith(ROOT.pathname)||url.pathname.includes('/api/'))return;
  const relative=url.pathname.slice(ROOT.pathname.length);
  const core=CORE.some(p=>new URL(p,ROOT).pathname===url.pathname);
  const photo=/^(homepage\/photos|outfit-independent\/public\/catalog-photos)\//.test(relative);
  if(!core&&!photo)return;
  // Only explicit public app assets are cached. Authenticated APIs and generated private images never enter this cache.
  event.respondWith(fetch(req).then(response=>{
    if(response.ok&&response.type==='basic'){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(req,copy)));}
    return response;
  }).catch(async()=>{const cached=await caches.match(req);if(cached)return cached;return Response.error();}));
});
