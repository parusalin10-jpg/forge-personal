const version='6'
const cacheName='forge-personal-v'+version
const files=['index.html','calendar.js','intake.js','app.js','plans.js','library.js','manifest.webmanifest','icon-192.png','icon-512.png']
const paths=new Map(files.map(file=>[new URL(file,self.registration.scope).pathname,file]))

// Fetch one release as a set, even when the CDN still serves older unversioned URLs.
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName)
  await Promise.all(files.map(async file=>{
    const response=await fetch('./'+file+'?v='+version,{cache:'reload'})
    if(!response.ok)throw Error(file)
    await cache.put('./'+file,response)
  }))
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys()
  await Promise.all(keys.filter(k=>k.startsWith('forge-personal-')&&k!==cacheName).map(k=>caches.delete(k)))
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url)
  if(event.request.method!=='GET'||url.origin!==location.origin)return
  const file=url.pathname===new URL(self.registration.scope).pathname?'index.html':paths.get(url.pathname)
  if(!file)return
  event.respondWith(caches.open(cacheName).then(async cache=>
    (await cache.match('./'+file))||fetch(event.request)))
})
