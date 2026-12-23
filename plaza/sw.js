// Guarda la app en el teléfono para que abra sin señal.
// Al cambiar algo de lib/, sube PESADO. Lo demás se renueva solo cuando hay internet.
const PESADO='plaza-lib-1',LIGERO='plaza-app';
const LIB=['vision_bundle.mjs','vision_wasm_internal.js','vision_wasm_internal.wasm','ojo.tflite','paytone.woff2','figtree.woff2'].map(f=>'lib/'+f);
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(Promise.all([caches.open(PESADO).then(c=>c.addAll(LIB)),caches.open(LIGERO).then(c=>c.addAll(['./','app.js?v=20261223a','manifest.webmanifest','icon-192.png','icon-180.png']))]))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('plaza-')&&x!==PESADO&&x!==LIGERO).map(x=>caches.delete(x)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 if(u.pathname.includes('/lib/'))return e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
 e.respondWith((async()=>{const c=await caches.open(LIGERO),g=await c.match(e.request);
  const red=fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r});
  if(!g)return red;red.catch(()=>{});return Promise.race([red.catch(()=>g),new Promise(r=>setTimeout(()=>r(g),2500))])})())});
