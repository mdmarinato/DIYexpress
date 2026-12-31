'use strict'
// Keep only the public app shell. Never cache dynamic pages, quote data, API
// responses, cookies or login/verification content.
const CACHE='diyexpress-public-shell-v2';
const PUBLIC=['/mobile-assets/offline.html','/mobile-assets/icon-192.png','/mobile-assets/icon-512.png','/manifest.webmanifest'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(PUBLIC))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('diyexpress-public-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(u.origin!==self.location.origin||e.request.method!=='GET'||u.pathname.startsWith('/api/')||u.pathname.startsWith('/pair')||u.pathname.startsWith('/gateway/'))return;
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match('/mobile-assets/offline.html')));return}
 if(PUBLIC.includes(u.pathname)&&!u.search)e.respondWith(caches.match(e.request).then(x=>x||fetch(e.request)));
});
