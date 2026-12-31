const PREFIX='mirna-kasa-'+self.registration.scope+'-';
const CACHE=PREFIX+'v8';
const FILES=['./','./index.html','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png',
  './dm-sans-latin.woff2','./dm-sans-latin-ext.woff2','./styles.css',
  './app.js','./scan.js','./receipts.js','./receipt-worker.js','./qr-reader.js','./ui.js','./forms.js','./core.js','./views.js','./charts.js','./icons.js','./import.js',
  './demo.js','./vault.js','./sync.js','./sync-config.js'];
const allowed=new Set(FILES.map(file=>new URL(file,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(FILES.map(file=>new Request(file,{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  await Promise.all((await caches.keys()).filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!allowed.has(e.request.url))return;
  e.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(e.request))||fetch(e.request)));
});
