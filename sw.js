// ComptaFS – fonctionne sans Internet : l'application est gardée sur l'appareil et se met à jour en arrière-plan
const C='comptafs-v50',F=['./','./index.html','./horsligne.js','./guide.js','./jspdf.umd.min.js','./facture.js','./qrcode.js','./jsQR.js','./a12a.js','./excel.js','./a12a.png','./manifest.json','./icon-192.png','./icon-512.png','./logo.png','./favicon.png','./apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>Promise.all(F.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})))));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{
 const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
 if(u.origin!==location.origin){   // bibliothèque externe (ExcelJS) : réseau d'abord, copie gardée en secours
  if(u.hostname==='cdnjs.cloudflare.com')e.respondWith(fetch(r).then(x=>{if(x.ok){const c=x.clone();caches.open(C).then(k=>k.put(r,c))}return x}).catch(()=>caches.match(r)));
  return}
 const cle=r.mode==='navigate'?new Request('./index.html'):r;   // la page s'ouvre aussi avec « ?reset=… »
 e.respondWith(caches.match(cle,{ignoreSearch:true}).then(hit=>{
  const reseau=fetch(r).then(x=>{if(x.ok){const c=x.clone();caches.open(C).then(k=>k.put(cle,c))}return x});
  if(hit){reseau.catch(()=>{});return hit}   // copie locale immédiate (même sans réseau ou réseau très lent), mise à jour en arrière-plan
  return reseau}))});
