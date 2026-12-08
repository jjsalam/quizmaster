const prefix="quizmaster:"+self.registration.scope+":";
const cacheName=prefix+"eb86443cf3775ac3";
const files=["assets/css/print.css", "assets/css/style.css", "assets/icons/apple-touch-icon.png", "assets/icons/brand.svg", "assets/icons/hero.svg", "assets/icons/icon-192.png", "assets/icons/icon-512.png", "assets/icons/icon-maskable-512.png", "assets/js/app.js", "assets/js/classroom.js", "assets/js/i18n.js", "assets/js/model.js", "assets/js/quiz-builder.js", "assets/js/reports.js", "assets/js/resources.js", "assets/js/storage.js", "assets/js/ui.js", "index.html", "manifest.webmanifest", "offline/quiz-master-offline.html", "samples/english-mathematics.json", "samples/tamil-general-knowledge.json", "samples/tamil-science.json"];
self.addEventListener("install",event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files.map(f=>new Request(new URL(f,self.registration.scope),{cache:"reload"}))))));
self.addEventListener("activate",event=>event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name);await self.clients.claim();})()));
self.addEventListener("fetch",event=>{if(event.request.method!=="GET"||new URL(event.request.url).origin!==self.location.origin)return;
event.respondWith((async()=>{const cache=await caches.open(cacheName);
const hit=await cache.match(event.request,{ignoreSearch:true});if(hit)return hit;
try{return await fetch(event.request);}catch(err){
if(event.request.mode==="navigate"){const page=await cache.match("index.html");if(page)return page;}
throw err;}})());});
