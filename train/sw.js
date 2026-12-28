// Opens the lock page when there is no signal. gate.js saves the encrypted
// copies after a correct password. This file never sees a password or a log.
'use strict';
const home=new URL('./',location).pathname;
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('fetch',event=>{
  const {mode,url}=event.request;
  if(mode==='navigate'&&new URL(url).pathname===home)event.respondWith(cover(event.request));
});
async function cover(request){
  const network=fetch(request).catch(()=>null);
  const slow=new Promise(done=>setTimeout(done,3000));
  const page=request.url.endsWith('?saved')?null:await Promise.race([network,slow]);
  // Status 0 is a redirect, which the browser follows itself.
  if(page?.status<400)return page;
  return await caches.match('./',{cacheName:'genesis-train'})||await network||Response.error();
}
